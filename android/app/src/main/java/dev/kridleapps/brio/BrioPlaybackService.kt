package dev.kridleapps.brio

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.ForwardingPlayer
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.ExoPlayer.PreloadConfiguration
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import androidx.media3.session.DefaultMediaNotificationProvider
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.google.common.util.concurrent.ListenableFuture
import com.google.common.util.concurrent.MoreExecutors

/**
 * Background playback foreground service using AndroidX Media3.
 * Renders One UI notification & lock-screen media controls, opens MainActivity on tap,
 * and forwards Next/Previous hardware & notification commands back to BrioMediaPlugin.
 */
class BrioPlaybackService : MediaSessionService() {
    private var mediaSession: MediaSession? = null
    private var notificationController: MediaController? = null
    private var notificationControllerFuture: ListenableFuture<MediaController>? = null
    private val mainHandler = Handler(Looper.getMainLooper())
    private var fadeRunnable: Runnable? = null
    private var decks: Array<ExoPlayer> = emptyArray()
    private var forwardingDecks: Array<ForwardingPlayer> = emptyArray()
    private var activeDeckIdx: Int = 0
    private var userVolume: Float = 1f
    private lateinit var mediaAudioAttributes: AudioAttributes

    companion object {
        const val YOUTUBE_USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15"
        const val NOTIFICATION_ID = 1001
        const val CHANNEL_ID = "brio_playback"

        @Volatile
        var instance: BrioPlaybackService? = null
        @Volatile
        var onRemoteAction: ((String) -> Unit)? = null
        @Volatile
        var activePlayer: ExoPlayer? = null
        @Volatile
        var audioSessionId: Int = 0
        @Volatile
        var isRunning: Boolean = false
    }

    override fun onCreate() {
        super.onCreate()
        instance = this
        isRunning = true
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = getSystemService(NotificationManager::class.java)
            if (manager?.getNotificationChannel(CHANNEL_ID) == null) {
                val channel = NotificationChannel(
                    CHANNEL_ID,
                    "Brio Playback",
                    NotificationManager.IMPORTANCE_LOW
                ).apply {
                    description = "Background music playback controls"
                    setShowBadge(false)
                }
                manager?.createNotificationChannel(channel)
            }
        }
        val audioAttributes = AudioAttributes.Builder()
            .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
            .setUsage(C.USAGE_MEDIA)
            .build()

        val httpFactory = DefaultHttpDataSource.Factory()
            .setUserAgent(YOUTUBE_USER_AGENT)
            .setDefaultRequestProperties(
                mapOf(
                    "Accept" to "*/*",
                    "Accept-Encoding" to "identity",
                    "Referer" to "https://www.youtube.com/",
                    "Origin" to "https://www.youtube.com"
                )
            )
            .setAllowCrossProtocolRedirects(true)

        val loadControl = DefaultLoadControl.Builder()
            .setBufferDurationsMs(15_000, 50_000, 1_000, 2_500)
            .build()

        mediaAudioAttributes = audioAttributes
        val buildDeck = {
            ExoPlayer.Builder(this)
                .setMediaSourceFactory(DefaultMediaSourceFactory(httpFactory))
                .setLoadControl(loadControl)
                .setAudioAttributes(audioAttributes, false)
                .setHandleAudioBecomingNoisy(true)
                .setWakeMode(C.WAKE_MODE_NETWORK)
                .build()
                .apply {
                    preloadConfiguration = PreloadConfiguration(7_000_000L)
                    if (audioSessionId > 0) setAudioSessionId(audioSessionId)
                }
        }
        audioSessionId = (getSystemService(Context.AUDIO_SERVICE) as AudioManager).generateAudioSessionId()
        val deckA = buildDeck()
        val deckB = buildDeck()
        decks = arrayOf(deckA, deckB)
        activeDeckIdx = 0
        activePlayer = deckA

        val wrapDeck = { base: ExoPlayer ->
            object : ForwardingPlayer(base) {
                override fun getAvailableCommands(): Player.Commands {
                    return super.getAvailableCommands().buildUpon()
                        .add(COMMAND_SEEK_TO_NEXT)
                        .add(COMMAND_SEEK_TO_NEXT_MEDIA_ITEM)
                        .add(COMMAND_SEEK_TO_PREVIOUS)
                        .add(COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM)
                        .build()
                }

                override fun isCommandAvailable(command: Int): Boolean {
                    return when (command) {
                        COMMAND_SEEK_TO_NEXT,
                        COMMAND_SEEK_TO_NEXT_MEDIA_ITEM,
                        COMMAND_SEEK_TO_PREVIOUS,
                        COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM -> true
                        else -> super.isCommandAvailable(command)
                    }
                }

                override fun hasNextMediaItem(): Boolean = true
                override fun hasPreviousMediaItem(): Boolean = true
                override fun seekToNext() { onRemoteAction?.invoke("next") }
                override fun seekToNextMediaItem() { onRemoteAction?.invoke("next") }
                override fun seekToPrevious() { onRemoteAction?.invoke("prev") }
                override fun seekToPreviousMediaItem() { onRemoteAction?.invoke("prev") }
            }
        }
        forwardingDecks = arrayOf(wrapDeck(deckA), wrapDeck(deckB))
        val forwardingPlayer = forwardingDecks[0]

        val launchIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val sessionActivity = PendingIntent.getActivity(
            this,
            0,
            launchIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        mediaSession = MediaSession.Builder(this, forwardingPlayer)
            .setSessionActivity(sessionActivity)
            .build()

        setMediaNotificationProvider(
            DefaultMediaNotificationProvider(
                this,
                { NOTIFICATION_ID },
                CHANNEL_ID,
                R.string.app_name
            ).apply {
                setSmallIcon(android.R.drawable.ic_media_play)
            }
        )

        // Keep a service-owned controller connected so notification state does not depend on the WebView.
        val sessionToken = SessionToken(this, ComponentName(this, BrioPlaybackService::class.java))
        notificationControllerFuture = MediaController.Builder(this, sessionToken).buildAsync()
        notificationControllerFuture?.addListener({
            notificationController = notificationControllerFuture?.get()
        }, MoreExecutors.directExecutor())
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? {
        return mediaSession
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        // Swiping Brio away from Recent Apps is an explicit stop gesture.
        mediaSession?.player?.pause()
        stopSelf()
        super.onTaskRemoved(rootIntent)
    }

    fun setUserVolume(vol: Float) {
        userVolume = vol.coerceIn(0f, 1f)
        activePlayer?.volume = userVolume
    }

    fun crossfadeTo(mediaItem: MediaItem, startMs: Long, autoPlay: Boolean, crossfadeMs: Long) {
        if (decks.size < 2) return
        fadeRunnable?.let { mainHandler.removeCallbacks(it) }
        fadeRunnable = null

        val current = decks[activeDeckIdx]
        val otherIdx = 1 - activeDeckIdx
        val nextDeck = decks[otherIdx]

        if (crossfadeMs > 500L && autoPlay && current.isPlaying) {
            val targetVol = userVolume.coerceIn(0.05f, 1f)
            activeDeckIdx = otherIdx
            activePlayer = nextDeck
            mediaSession?.setPlayer(forwardingDecks[otherIdx])

            nextDeck.setMediaItem(mediaItem, startMs)
            nextDeck.prepare()
            nextDeck.volume = 0f
            nextDeck.playWhenReady = true

            var fadeStartedAt = 0L
            val runnable = object : Runnable {
                override fun run() {
                    if (fadeStartedAt == 0L) {
                        if (nextDeck.playbackState == Player.STATE_READY || nextDeck.isPlaying) {
                            fadeStartedAt = SystemClock.elapsedRealtime()
                        } else {
                            mainHandler.postDelayed(this, 40L)
                            return
                        }
                    }
                    val t = ((SystemClock.elapsedRealtime() - fadeStartedAt).toFloat() / crossfadeMs.toFloat()).coerceIn(0f, 1f)
                    val outGain = kotlin.math.cos(t * Math.PI * 0.5).toFloat()
                    val inGain = kotlin.math.sin(t * Math.PI * 0.5).toFloat()
                    current.volume = targetVol * outGain
                    nextDeck.volume = targetVol * inGain
                    if (t < 1f) {
                        mainHandler.postDelayed(this, 40L)
                    } else {
                        current.pause()
                        current.clearMediaItems()
                        current.volume = targetVol
                        nextDeck.volume = userVolume
                        fadeRunnable = null
                    }
                }
            }
            fadeRunnable = runnable
            mainHandler.postDelayed(runnable, 40L)
        } else {
            nextDeck.pause()
            nextDeck.clearMediaItems()
            current.volume = userVolume
            current.setMediaItem(mediaItem, startMs)
            current.prepare()
            current.playWhenReady = autoPlay
        }
    }

    override fun onDestroy() {
        fadeRunnable?.let { mainHandler.removeCallbacks(it) }
        fadeRunnable = null
        instance = null
        isRunning = false
        onRemoteAction = null
        activePlayer = null
        notificationControllerFuture?.let { MediaController.releaseFuture(it) }
        notificationController = null
        notificationControllerFuture = null
        mediaSession?.run {
            release()
            mediaSession = null
        }
        decks.forEach { it.release() }
        decks = emptyArray()
        super.onDestroy()
    }
}
