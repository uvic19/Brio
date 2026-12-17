package dev.kridleapps.brio

import android.Manifest
import android.content.ComponentName
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.common.util.concurrent.ListenableFuture
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

@CapacitorPlugin(name = "BrioMedia")
class BrioMediaPlugin : Plugin() {
    private var controllerFuture: ListenableFuture<MediaController>? = null
    private var mediaController: MediaController? = null
    private val executor = Executors.newSingleThreadExecutor()
    private val loadGeneration = AtomicInteger(0)

    override fun load() {
        requestNotificationPermissionIfNeeded()
        val sessionToken = SessionToken(context, ComponentName(context, BrioPlaybackService::class.java))
        controllerFuture = MediaController.Builder(context, sessionToken).buildAsync()
        controllerFuture?.addListener({
            val controller = controllerFuture?.get() ?: return@addListener
            mediaController = controller
            controller.addListener(object : Player.Listener {
                override fun onIsPlayingChanged(isPlaying: Boolean) {
                    emitPlaybackState(if (isPlaying) 1 else 2)
                }

                override fun onPlaybackStateChanged(playbackState: Int) {
                    if (playbackState == Player.STATE_ENDED) {
                        emitPlaybackState(0)
                    }
                }

                override fun onPlayerError(error: PlaybackException) {
                    val payload = JSObject()
                    payload.put("code", error.errorCode)
                    payload.put("message", error.message ?: "Playback error")
                    notifyListeners("playbackError", payload)
                }
            })
        }, ContextCompat.getMainExecutor(context))
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
        val granted = ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
            PackageManager.PERMISSION_GRANTED
        if (!granted && activity != null) {
            ActivityCompat.requestPermissions(activity, arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1001)
        }
    }

    private fun emitPlaybackState(state: Int) {
        val controller = mediaController ?: return
        val payload = JSObject()
        payload.put("state", state)
        payload.put("positionSec", controller.currentPosition / 1000.0)
        payload.put("durationSec", if (controller.duration > 0) controller.duration / 1000.0 else 0.0)
        notifyListeners("playbackState", payload)
    }

    private fun resolveIosAudioUrl(videoId: String): String {
        val endpoint = URL("https://www.youtube.com/youtubei/v1/player?prettyPrint=false")
        val conn = (endpoint.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 10000
            readTimeout = 10000
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("User-Agent", "com.google.ios.youtube/19.45.4 (iPhone16,2; U; CPU iOS 18_1_0 like Mac OS X)")
        }

        val body = JSONObject().apply {
            put("videoId", videoId)
            put("context", JSONObject().put("client", JSONObject().apply {
                put("clientName", "IOS")
                put("clientVersion", "19.45.4")
                put("deviceMake", "Apple")
                put("deviceModel", "iPhone16,2")
                put("osName", "iPhone")
                put("osVersion", "18.1.0.22B83")
            }))
        }

        OutputStreamWriter(conn.outputStream).use { it.write(body.toString()) }
        val status = conn.responseCode
        val stream = if (status in 200..299) conn.inputStream else conn.errorStream
        val text = BufferedReader(InputStreamReader(stream)).use { it.readText() }
        if (status !in 200..299) throw IllegalStateException("Innertube HTTP $status")

        val json = JSONObject(text)
        val formats = json.optJSONObject("streamingData")?.optJSONArray("adaptiveFormats")
            ?: throw IllegalStateException("No streamingData available")

        var bestUrl: String? = null
        var bestBitrate = -1
        for (i in 0 until formats.length()) {
            val fmt = formats.getJSONObject(i)
            val mime = fmt.optString("mimeType", "")
            val url = fmt.optString("url", "")
            if (!mime.startsWith("audio/") || url.isEmpty()) continue
            if (url.contains(".m3u8") || url.contains("hls_playlist")) continue
            val bitrate = fmt.optInt("bitrate", 0)
            if (bitrate > bestBitrate) {
                bestBitrate = bitrate
                bestUrl = url
            }
        }
        return bestUrl ?: throw IllegalStateException("No direct audio stream found")
    }

    @PluginMethod
    fun playTrack(call: PluginCall) {
        val videoId = call.getString("videoId") ?: ""
        val explicitUrl = call.getString("url")
        if (explicitUrl.isNullOrEmpty() && videoId.isEmpty()) {
            call.reject("videoId or url is required")
            return
        }

        val title = call.getString("title") ?: "Unknown Track"
        val artist = call.getString("artist") ?: "Unknown Artist"
        val artworkUrl = call.getString("artworkUrl")
        val startSeconds = call.getDouble("startSeconds") ?: 0.0
        val autoPlay = call.getBoolean("autoPlay") ?: true
        val gen = loadGeneration.incrementAndGet()

        executor.execute {
            try {
                val streamUrl = if (!explicitUrl.isNullOrEmpty()) explicitUrl else resolveIosAudioUrl(videoId)
                if (gen != loadGeneration.get()) return@execute

                val metadata = MediaMetadata.Builder()
                    .setTitle(title)
                    .setArtist(artist)
                    .apply { if (!artworkUrl.isNullOrEmpty()) setArtworkUri(Uri.parse(artworkUrl)) }
                    .build()

                val mediaItem = MediaItem.Builder()
                    .setUri(streamUrl)
                    .setMediaMetadata(metadata)
                    .build()

                bridge.executeOnMainThread {
                    if (gen != loadGeneration.get()) return@executeOnMainThread
                    mediaController?.apply {
                        setMediaItem(mediaItem, (startSeconds * 1000.0).toLong())
                        prepare()
                        playWhenReady = autoPlay
                    }
                    call.resolve()
                }
            } catch (e: Exception) {
                if (gen == loadGeneration.get()) {
                    call.reject(e.message ?: "Failed to resolve audio stream", e)
                }
            }
        }
    }

    @PluginMethod
    fun pause(call: PluginCall) {
        loadGeneration.incrementAndGet()
        bridge.executeOnMainThread {
            mediaController?.pause()
            call.resolve()
        }
    }

    @PluginMethod
    fun resume(call: PluginCall) {
        bridge.executeOnMainThread {
            mediaController?.play()
            call.resolve()
        }
    }

    @PluginMethod
    fun seekTo(call: PluginCall) {
        val positionMs = call.getLong("positionMs") ?: 0L
        bridge.executeOnMainThread {
            mediaController?.seekTo(positionMs)
            call.resolve()
        }
    }

    @PluginMethod
    fun setVolume(call: PluginCall) {
        val vol = (call.getDouble("volume") ?: 1.0).toFloat().coerceIn(0f, 1f)
        bridge.executeOnMainThread {
            mediaController?.volume = vol
            call.resolve()
        }
    }

    @PluginMethod
    fun getStatus(call: PluginCall) {
        bridge.executeOnMainThread {
            val controller = mediaController
            val ret = JSObject()
            if (controller == null) {
                ret.put("state", 2)
                ret.put("positionSec", 0.0)
                ret.put("durationSec", 0.0)
            } else {
                val state = when {
                    controller.playbackState == Player.STATE_ENDED -> 0
                    controller.isPlaying -> 1
                    else -> 2
                }
                ret.put("state", state)
                ret.put("positionSec", controller.currentPosition / 1000.0)
                ret.put("durationSec", if (controller.duration > 0) controller.duration / 1000.0 else 0.0)
            }
            call.resolve(ret)
        }
    }

    override fun handleOnDestroy() {
        executor.shutdownNow()
        controllerFuture?.let { MediaController.releaseFuture(it) }
        super.handleOnDestroy()
    }
}
