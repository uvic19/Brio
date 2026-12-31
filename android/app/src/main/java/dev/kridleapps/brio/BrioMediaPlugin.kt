package dev.kridleapps.brio

import android.Manifest
import android.app.Dialog
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.util.Log
import android.view.Gravity
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.ProgressBar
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
import org.schabi.newpipe.extractor.NewPipe
import org.schabi.newpipe.extractor.downloader.Downloader
import org.schabi.newpipe.extractor.downloader.Request
import org.schabi.newpipe.extractor.downloader.Response
import java.io.BufferedReader
import java.io.ByteArrayOutputStream
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.ServerSocket
import java.net.URL
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.util.Collections
import java.util.LinkedHashMap
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.ConcurrentLinkedDeque
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

private class BrioExtractorDownloader : Downloader() {
    override fun execute(request: Request): Response {
        val targetUrl = request.url()
        val connection = (URL(targetUrl).openConnection() as HttpURLConnection).apply {
            requestMethod = request.httpMethod()
            connectTimeout = 10_000
            readTimeout = 15_000
            instanceFollowRedirects = true
            useCaches = false
            setRequestProperty("User-Agent", "Mozilla/5.0 (Android 14; Mobile) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36")
            request.headers().forEach { (name, values) ->
                values.forEach { value -> setRequestProperty(name, value) }
            }
            val data = request.dataToSend()
            if (data != null && data.isNotEmpty()) {
                doOutput = true
                outputStream.use { it.write(data) }
            }
        }
        val status = connection.responseCode
        val bodyStream = if (status in 200..399) connection.inputStream else connection.errorStream
        val body = bodyStream?.use { it.readBytes().toString(StandardCharsets.UTF_8) } ?: ""
        val headers = connection.headerFields
            .filterKeys { it != null }
            .mapKeys { it.key!! }
            .mapValues { it.value ?: emptyList() }
        return Response(status, connection.responseMessage ?: "", headers, body, connection.url.toString())
    }
}

@CapacitorPlugin(name = "BrioMedia")
class BrioMediaPlugin : Plugin() {
    private data class CachedStream(val url: String, val expiresAt: Long)

    private object ExtractorRuntime {
        private val initialized = AtomicBoolean(false)

        fun ensureInitialized() {
            if (initialized.compareAndSet(false, true)) {
                NewPipe.init(BrioExtractorDownloader())
            }
        }
    }

    private var controllerFuture: ListenableFuture<MediaController>? = null
    private var mediaController: MediaController? = null
    private val executor = Executors.newSingleThreadExecutor()
    private val prefetchExecutor = Executors.newSingleThreadExecutor()
    private val authExecutor = Executors.newSingleThreadExecutor()
    private val remoteActionExecutor = Executors.newSingleThreadScheduledExecutor()
    private val loadGeneration = AtomicInteger(0)
    private val upcomingQueue = ConcurrentLinkedDeque<JSONObject>()
    private val autoPlayedHistory = ConcurrentLinkedDeque<String>()
    private val streamCache = ConcurrentHashMap<String, CachedStream>()
    @Volatile
    private var lastJsPlayAt: Long = 0L
    @Volatile
    private var currentVideoId: String = ""
    @Volatile
    private var currentStartMs: Long = 0L
    @Volatile
    private var currentAutoPlay: Boolean = true
    @Volatile
    private var currentMetadata: MediaMetadata? = null
    @Volatile
    private var currentClientAttempt: Int = 0
    @Volatile
    private var pendingAutoAdvanceVideoId: String? = null
    @Volatile
    private var pendingMediaItem: Triple<MediaItem, Long, Boolean>? = null
    @Volatile
    private var activeAuthServer: ServerSocket? = null
    private val sessionPrefs by lazy { context.getSharedPreferences("brio_youtube_session", 0) }
    private val playbackPrefs by lazy { context.getSharedPreferences("brio_native_playback", 0) }

    override fun load() {
        requestNotificationPermissionIfNeeded()
        BrioPlaybackService.onRemoteAction = { action ->
            val beforeTs = lastJsPlayAt
            val payload = JSObject()
            payload.put("action", action)
            notifyListeners("remoteCommand", payload)
            if (action == "next") {
                remoteActionExecutor.schedule({
                    if (lastJsPlayAt == beforeTs && upcomingQueue.isNotEmpty()) {
                        advanceNativeQueue()
                    }
                }, 350, TimeUnit.MILLISECONDS)
            }
        }
        val sessionToken = SessionToken(context, ComponentName(context, BrioPlaybackService::class.java))
        controllerFuture = MediaController.Builder(context, sessionToken).buildAsync()
        controllerFuture?.addListener({
            val controller = controllerFuture?.get() ?: return@addListener
            mediaController = controller
            pendingMediaItem?.let { (item, startMs, autoPlay) ->
                pendingMediaItem = null
                controller.setMediaItem(item, startMs)
                controller.prepare()
                controller.playWhenReady = autoPlay
                if (autoPlay) controller.play()
            }
            controller.addListener(object : Player.Listener {
                override fun onIsPlayingChanged(isPlaying: Boolean) {
                    if (controller.playbackState == Player.STATE_ENDED) return
                    if (!isPlaying && controller.playbackState == Player.STATE_BUFFERING && controller.playWhenReady) return
                    emitPlaybackState(if (isPlaying) 1 else 2)
                    BrioWidgetProvider.saveStateAndRefresh(
                        context,
                        currentMetadata?.title?.toString() ?: "Brio",
                        currentMetadata?.artist?.toString() ?: "Tap to open player",
                        isPlaying
                    )
                }

                override fun onPlaybackStateChanged(playbackState: Int) {
                    if (playbackState == Player.STATE_ENDED) {
                        if (upcomingQueue.isNotEmpty()) {
                            advanceNativeQueue()
                        } else {
                            emitPlaybackState(0)
                        }
                    } else if (playbackState == Player.STATE_READY && controller.isPlaying) {
                        val readyVideoId = pendingAutoAdvanceVideoId
                        if (readyVideoId != null && readyVideoId == controller.currentMediaItem?.mediaId) {
                            pendingAutoAdvanceVideoId = null
                            val event = JSObject()
                            event.put("videoId", readyVideoId)
                            notifyListeners("trackAutoAdvanced", event)
                        }
                        emitPlaybackState(1)
                    }
                }

                override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
                    val videoId = mediaItem?.mediaId.orEmpty()
                    if (videoId.isNotEmpty()) {
                        currentVideoId = videoId
                        currentMetadata = mediaItem?.mediaMetadata
                        if (reason == Player.MEDIA_ITEM_TRANSITION_REASON_AUTO) {
                            currentStartMs = 0L
                            currentAutoPlay = true
                            currentClientAttempt = 0
                        }
                        playbackPrefs.edit().putString("videoId", videoId).apply()
                        if (pendingAutoAdvanceVideoId == videoId) {
                            upcomingQueue.removeIf { it.optString("videoId") == videoId }
                        }
                        BrioWidgetProvider.saveStateAndRefresh(
                            context,
                            currentMetadata?.title?.toString() ?: "Brio",
                            currentMetadata?.artist?.toString() ?: "Tap to open player",
                            controller.isPlaying
                        )
                    }
                }

                override fun onPlayerError(error: PlaybackException) {
                    val vid = currentVideoId
                    val nextAttempt = currentClientAttempt + 1
                    if (vid.isNotEmpty() && nextAttempt <= 1) {
                        currentClientAttempt = nextAttempt
                        val gen = loadGeneration.get()
                        executor.execute {
                            try {
                                val fallbackUrl = resolveNewPipeAudioUrl(vid, forceRefresh = true)
                                if (gen != loadGeneration.get()) return@execute
                                val item = MediaItem.Builder()
                                    .setMediaId(vid)
                                    .setUri(fallbackUrl)
                                    .apply { currentMetadata?.let { setMediaMetadata(it) } }
                                    .build()
                                bridge.executeOnMainThread {
                                    if (gen != loadGeneration.get()) return@executeOnMainThread
                                    mediaController?.apply {
                                        setMediaItem(item, currentStartMs)
                                        prepare()
                                        playWhenReady = currentAutoPlay
                                    }
                                }
                                return@execute
                            } catch (_: Exception) {
                                // Fall through to emit playbackError to JS
                            }
                        }
                        return
                    }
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
        playbackPrefs.edit()
            .putString("videoId", currentVideoId)
            .putLong("positionMs", controller.currentPosition)
            .apply()
        val payload = JSObject()
        val videoId = controller.currentMediaItem?.mediaId?.takeIf { it.isNotEmpty() }
            ?: currentVideoId.takeIf { it.isNotEmpty() }
            ?: playbackPrefs.getString("videoId", "")
            ?: ""
        payload.put("videoId", videoId)
        payload.put("state", state)
        payload.put("positionSec", controller.currentPosition / 1000.0)
        payload.put("durationSec", if (controller.duration > 0) controller.duration / 1000.0 else 0.0)
        notifyListeners("playbackState", payload)
    }

    @Volatile
    private var cachedVisitorData: String = ""
    @Volatile
    private var visitorExpiresAt: Long = 0L

    private fun getVisitorData(userAgent: String): String {
        val now = System.currentTimeMillis()
        if (cachedVisitorData.isNotEmpty() && visitorExpiresAt > now) return cachedVisitorData
        return try {
            val endpoint = URL("https://www.youtube.com/youtubei/v1/visitor_id?prettyPrint=false")
            val conn = (endpoint.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 4000
                readTimeout = 5000
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("User-Agent", userAgent)
            }
            val body = """{"context":{"client":{"clientName":"WEB","clientVersion":"2.20250101.00.00"}}}"""
            OutputStreamWriter(conn.outputStream).use { it.write(body) }
            val text = BufferedReader(InputStreamReader(conn.inputStream)).use { it.readText() }
            val v = JSONObject(text).optJSONObject("responseContext")?.optString("visitorData", "") ?: ""
            if (v.isNotEmpty()) {
                cachedVisitorData = v
                visitorExpiresAt = now + 6L * 60L * 60L * 1000L
            }
            v
        } catch (_: Exception) {
            ""
        }
    }

    private fun fetchClientAudioUrl(videoId: String, clientName: String, clientVersion: String, userAgent: String, extraClient: JSONObject): String {
        val visitorData = getVisitorData(userAgent)
        val clientIdHeader = when (clientName) {
            "VISIONOS" -> "101"
            "ANDROID_VR" -> "28"
            else -> "5"
        }
        val endpoint = URL("https://www.youtube.com/youtubei/v1/player?prettyPrint=false")
        val conn = (endpoint.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 5000
            readTimeout = 7000
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("User-Agent", userAgent)
            setRequestProperty("X-YouTube-Client-Name", clientIdHeader)
            setRequestProperty("X-YouTube-Client-Version", clientVersion)
            if (visitorData.isNotEmpty()) setRequestProperty("X-Goog-Visitor-Id", visitorData)
        }

        conn.setRequestProperty("Origin", "https://www.youtube.com")
        conn.setRequestProperty("X-Origin", "https://www.youtube.com")
        val clientObj = JSONObject().apply {
            put("clientName", clientName)
            put("clientVersion", clientVersion)
            put("hl", "en")
            put("gl", "US")
            if (visitorData.isNotEmpty()) put("visitorData", visitorData)
            val keys = extraClient.keys()
            while (keys.hasNext()) {
                val k = keys.next()
                put(k, extraClient.get(k))
            }
        }
        val body = JSONObject().apply {
            put("videoId", videoId)
            put("context", JSONObject().put("client", clientObj))
            put("contentCheckOk", true)
            put("racyCheckOk", true)
        }

        OutputStreamWriter(conn.outputStream).use { it.write(body.toString()) }
        val status = conn.responseCode
        val stream = if (status in 200..299) conn.inputStream else conn.errorStream
        val text = BufferedReader(InputStreamReader(stream)).use { it.readText() }
        if (status !in 200..299) {
            if (text.contains("LOGIN_REQUIRED", ignoreCase = true)) {
                throw IllegalStateException("LOGIN_REQUIRED: Connect your YouTube session in Settings")
            }
            throw IllegalStateException("Innertube HTTP $status")
        }

        val json = JSONObject(text)
        val formats = json.optJSONObject("streamingData")?.optJSONArray("adaptiveFormats")
            ?: throw IllegalStateException("No streamingData available")

        var bestUrl: String? = null
        var bestScore = -1
        for (i in 0 until formats.length()) {
            val fmt = formats.getJSONObject(i)
            val mime = fmt.optString("mimeType", "")
            val url = fmt.optString("url", "")
            if (!mime.startsWith("audio/") || url.isEmpty()) continue
            if (mime.contains("ec-3") || mime.contains("ac-3")) continue
            if (url.contains(".m3u8") || url.contains("hls_playlist")) continue
            val bitrate = fmt.optInt("bitrate", 0)
            val itag = fmt.optInt("itag", 0)
            // Prefer AAC-LC itag 140 (avoids 1 MiB byte-range cutoffs) then Opus 251.
            val itagBonus = when (itag) {
                140 -> 2_000_000
                251 -> 1_500_000
                else -> if (mime.contains("mp4a.40.2") || mime.contains("opus")) 1_000_000 else 0
            }
            val score = itagBonus + bitrate
            if (score > bestScore) {
                bestScore = score
                bestUrl = url
            }
        }
        return bestUrl ?: throw IllegalStateException("No direct audio stream found")
    }

    private fun resolveAudioUrlForAttempt(videoId: String, attempt: Int): String {
        return when (attempt) {
            0 -> fetchClientAudioUrl(
                videoId,
                "VISIONOS",
                "1.02",
                "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
                JSONObject().apply {
                    put("deviceMake", "Apple")
                    put("deviceModel", "RealityDevice17,1")
                    put("osName", "visionOS")
                    put("osVersion", "26.5.23O471")
                }
            )
            1 -> fetchClientAudioUrl(
                videoId,
                "ANDROID_VR",
                "1.60.19",
                "com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip",
                JSONObject().apply {
                    put("deviceMake", "Oculus")
                    put("deviceModel", "Quest 3")
                    put("androidSdkVersion", 32)
                    put("osName", "Android")
                    put("osVersion", "12L")
                }
            )
            else -> fetchClientAudioUrl(
                videoId,
                "IOS",
                "20.11.6",
                "com.google.ios.youtube/20.11.6 (iPhone10,4; U; CPU iOS 16_7_7 like Mac OS X)",
                JSONObject().apply {
                    put("deviceMake", "Apple")
                    put("deviceModel", "iPhone10,4")
                    put("osName", "iOS")
                    put("osVersion", "16.7.7.20H330")
                }
            )
        }
    }

    private fun resolveIosAudioUrl(videoId: String): Pair<String, Int> {
        for (attempt in 0..2) {
            try {
                return resolveAudioUrlForAttempt(videoId, attempt) to attempt
            } catch (error: Exception) {
                Log.w("BrioMedia", "Innertube attempt $attempt failed for $videoId: ${error.message}")
                if (error.message?.contains("LOGIN_REQUIRED", ignoreCase = true) == true) throw error
                // Try next Innertube client
            }
        }
        throw IllegalStateException("All Innertube clients failed for $videoId")
    }

    private fun resolveNewPipeAudioUrl(videoId: String, forceRefresh: Boolean = false): String {
        val now = System.currentTimeMillis()
        if (!forceRefresh) {
            streamCache[videoId]?.takeIf { it.expiresAt > now }?.let { return it.url }
        }
        ExtractorRuntime.ensureInitialized()
        val service = NewPipe.getService("YouTube")
        val extractor = service.getStreamExtractor("https://www.youtube.com/watch?v=$videoId")
        extractor.fetchPage()
        val stream = extractor.audioStreams
            .asSequence()
            .filter { it.isUrl && !it.url.isNullOrEmpty() }
            .filter { it.format?.mimeType?.startsWith("audio/") == true }
            .maxByOrNull { it.averageBitrate }
            ?: throw IllegalStateException("NewPipeExtractor returned no audio stream for $videoId")
        Log.i("BrioMedia", "NewPipe resolved $videoId codec=${stream.codec} bitrate=${stream.averageBitrate}")
        val resolvedUrl = stream.url ?: throw IllegalStateException("NewPipeExtractor returned an empty audio URL for $videoId")
        streamCache[videoId] = CachedStream(resolvedUrl, now + 4 * 60 * 1000)
        return resolvedUrl
    }

    private fun upgradeArtworkUrl(rawUrl: String?): String? {
        if (rawUrl.isNullOrEmpty()) return rawUrl
        var upgraded = rawUrl
        if (upgraded.contains("googleusercontent.com") && upgraded.contains("=w")) {
            upgraded = upgraded.replace(Regex("=w\\d+-h\\d+[^\\s]*"), "=w544-h544-l90-rj")
        }
        if (upgraded.contains("i.ytimg.com/vi/")) {
            upgraded = upgraded
                .replace("/default.jpg", "/sddefault.jpg")
                .replace("/mqdefault.jpg", "/sddefault.jpg")
                .replace("/hqdefault.jpg", "/sddefault.jpg")
        }
        return upgraded
    }

    private fun prefetchNextIntoPlayer() {
        val nextTrack = upcomingQueue.peekFirst() ?: return
        val nextId = nextTrack.optString("videoId", "")
        if (nextId.isEmpty()) return
        val gen = loadGeneration.get()
        prefetchExecutor.execute {
            try {
                if (gen != loadGeneration.get()) return@execute
                val url = resolveNewPipeAudioUrl(nextId)
                if (gen != loadGeneration.get()) return@execute
                val title = nextTrack.optString("title", "Unknown Track")
                val artist = nextTrack.optString("artist", "Unknown Artist")
                val artwork = upgradeArtworkUrl(nextTrack.optString("artworkUrl", ""))
                val metadata = MediaMetadata.Builder()
                    .setTitle(title)
                    .setArtist(artist)
                    .apply { if (!artwork.isNullOrEmpty()) setArtworkUri(Uri.parse(artwork)) }
                    .build()
                val nextItem = MediaItem.Builder()
                    .setMediaId(nextId)
                    .setUri(url)
                    .setMediaMetadata(metadata)
                    .build()
                bridge.executeOnMainThread {
                    if (gen != loadGeneration.get()) return@executeOnMainThread
                    val controller = mediaController ?: return@executeOnMainThread
                    if (controller.currentMediaItem?.mediaId == nextId) return@executeOnMainThread
                    val nextIndex = controller.currentMediaItemIndex + 1
                    if (controller.mediaItemCount > nextIndex) {
                        if (controller.getMediaItemAt(nextIndex).mediaId == nextId) return@executeOnMainThread
                        controller.removeMediaItems(nextIndex, controller.mediaItemCount)
                    }
                    controller.addMediaItem(nextItem)
                }
            } catch (_: Exception) {
                // Best-effort native pre-buffer
            }
        }
    }

    @Synchronized
    private fun advanceNativeQueue(onComplete: ((Boolean, String?) -> Unit)? = null) {
        lastJsPlayAt = System.currentTimeMillis()
        val nextTrack = upcomingQueue.pollFirst()
        val nextId = nextTrack?.optString("videoId", "") ?: ""
        if (nextTrack == null || nextId.isEmpty()) {
            onComplete?.invoke(false, null)
            return
        }
        autoPlayedHistory.addLast(nextId)
        val title = nextTrack.optString("title", "Unknown Track")
        val artist = nextTrack.optString("artist", "Unknown Artist")
        val artwork = upgradeArtworkUrl(nextTrack.optString("artworkUrl", ""))

        bridge.executeOnMainThread {
            val controller = mediaController
            val hasPrebuffered = controller != null &&
                controller.hasNextMediaItem() &&
                controller.getMediaItemAt(controller.currentMediaItemIndex + 1).mediaId == nextId
            if (hasPrebuffered && controller != null) {
                if (!BrioPlaybackService.isRunning) {
                    try {
                        ContextCompat.startForegroundService(context, Intent(context, BrioPlaybackService::class.java))
                    } catch (_: Exception) {
                        // Service already bound by MediaController or background restriction active
                    }
                }
                controller.seekToNextMediaItem()
                controller.play()
                val event = JSObject()
                event.put("videoId", nextId)
                notifyListeners("trackAutoAdvanced", event)
                prefetchNextIntoPlayer()
                onComplete?.invoke(true, nextId)
            } else {
                controller?.pause()
                emitPlaybackState(2)
                startPlaybackInternal(nextId, null, title, artist, artwork, 0.0, true, null)
                onComplete?.invoke(true, nextId)
            }
        }
    }

    @PluginMethod
    fun advanceNativeQueue(call: PluginCall) {
        advanceNativeQueue { advanced, nextId ->
            val ret = JSObject()
            ret.put("advanced", advanced)
            if (!nextId.isNullOrEmpty()) ret.put("videoId", nextId)
            call.resolve(ret)
        }
    }

    @PluginMethod
    fun setUpcomingQueue(call: PluginCall) {
        val arr = call.getArray("tracks")
        upcomingQueue.clear()
        if (arr != null) {
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                if (obj.optString("videoId", "").isNotEmpty()) {
                    upcomingQueue.addLast(obj)
                }
            }
        }
        bridge.executeOnMainThread {
            val controller = mediaController
            if (controller != null) {
                val nextIndex = controller.currentMediaItemIndex + 1
                if (controller.mediaItemCount > nextIndex) {
                    controller.removeMediaItems(nextIndex, controller.mediaItemCount)
                }
            }
            if (pendingAutoAdvanceVideoId != controller?.currentMediaItem?.mediaId) {
                pendingAutoAdvanceVideoId = null
            }
        }
        call.resolve()
        prefetchNextIntoPlayer()
    }

    @PluginMethod
    fun consumeAutoPlayed(call: PluginCall) {
        val list = com.getcapacitor.JSArray()
        while (autoPlayedHistory.isNotEmpty()) {
            autoPlayedHistory.pollFirst()?.let { list.put(it) }
        }
        val ret = JSObject()
        ret.put("videoIds", list)
        call.resolve(ret)
    }

    @PluginMethod
    fun playTrack(call: PluginCall) {
        val videoId = call.getString("videoId") ?: ""
        val explicitUrl = call.getString("url")
        if (explicitUrl.isNullOrEmpty() && videoId.isEmpty()) {
            call.reject("videoId or url is required")
            return
        }

        lastJsPlayAt = System.currentTimeMillis()
        val title = call.getString("title") ?: "Unknown Track"
        val artist = call.getString("artist") ?: "Unknown Artist"
        val artworkUrl = upgradeArtworkUrl(call.getString("artworkUrl"))
        val startSeconds = call.getDouble("startSeconds") ?: 0.0
        val autoPlay = call.getBoolean("autoPlay") ?: true
        val crossfadeMs = ((call.getDouble("crossfadeSec") ?: 0.0) * 1000.0).toLong().coerceAtLeast(0L)
        startPlaybackInternal(videoId, explicitUrl, title, artist, artworkUrl, startSeconds, autoPlay, call, crossfadeMs)
    }

    private fun startPlaybackInternal(
        videoId: String,
        explicitUrl: String?,
        title: String,
        artist: String,
        artworkUrl: String?,
        startSeconds: Double,
        autoPlay: Boolean,
        call: PluginCall?,
        crossfadeMs: Long = 0L
    ) {
        val gen = loadGeneration.incrementAndGet()
        currentVideoId = videoId
        currentStartMs = (startSeconds * 1000.0).toLong()
        currentAutoPlay = autoPlay
        playbackPrefs.edit()
            .putString("videoId", videoId)
            .putLong("positionMs", currentStartMs)
            .apply()

        executor.execute {
            try {
                val (streamUrl, attemptIdx) = if (!explicitUrl.isNullOrEmpty()) {
                    explicitUrl to 0
                } else {
                    try {
                        resolveIosAudioUrl(videoId)
                    } catch (innertubeErr: Exception) {
                        Log.w("BrioMedia", "Innertube fast path failed for $videoId, trying NewPipe: ${innertubeErr.message}")
                        if (innertubeErr.message?.contains("LOGIN_REQUIRED", ignoreCase = true) == true) throw innertubeErr
                        resolveNewPipeAudioUrl(videoId) to 0
                    }
                }
                if (gen != loadGeneration.get()) return@execute
                currentClientAttempt = attemptIdx

                val metadata = MediaMetadata.Builder()
                    .setTitle(title)
                    .setArtist(artist)
                    .apply { if (!artworkUrl.isNullOrEmpty()) setArtworkUri(Uri.parse(artworkUrl)) }
                    .build()
                currentMetadata = metadata

                val mediaItem = MediaItem.Builder()
                            .setMediaId(videoId)
                    .setUri(streamUrl)
                    .setMediaMetadata(metadata)
                    .build()

                bridge.executeOnMainThread {
                    if (gen != loadGeneration.get()) return@executeOnMainThread
                    pendingAutoAdvanceVideoId = if (call == null) videoId else null
                    val autoPlayFlag = currentAutoPlay
                    if (autoPlayFlag && !BrioPlaybackService.isRunning) {
                        try {
                            ContextCompat.startForegroundService(context, Intent(context, BrioPlaybackService::class.java))
                        } catch (_: Exception) {
                            // MediaController binding starts the MediaSessionService safely
                        }
                    }
                    val startMs = (startSeconds * 1000.0).toLong()
                    val controller = mediaController
                    val service = BrioPlaybackService.instance
                    if (controller == null) {
                        pendingMediaItem = Triple(mediaItem, startMs, autoPlayFlag)
                    } else if (service != null) {
                        service.crossfadeTo(mediaItem, startMs, autoPlayFlag, crossfadeMs)
                    } else {
                        controller.setMediaItem(mediaItem, startMs)
                        controller.prepare()
                        controller.playWhenReady = autoPlayFlag
                    }
                    call?.resolve()
                }
            } catch (e: Exception) {
                if (gen == loadGeneration.get()) {
                    if (call != null) {
                        call.reject(e.message ?: "Failed to resolve audio stream", e)
                    } else {
                        val payload = JSObject()
                        payload.put("code", 150)
                        payload.put("message", e.message ?: "Failed to resolve audio stream")
                        notifyListeners("playbackError", payload)
                    }
                }
            }
        }
    }

    @PluginMethod
    fun pause(call: PluginCall) {
        bridge.executeOnMainThread {
            mediaController?.pause()
            call.resolve()
        }
    }

    @PluginMethod
    fun resume(call: PluginCall) {
        currentAutoPlay = true
        pendingMediaItem = pendingMediaItem?.let { (item, startMs, _) -> Triple(item, startMs, true) }
        bridge.executeOnMainThread {
            if (!BrioPlaybackService.isRunning) {
                try {
                    ContextCompat.startForegroundService(context, Intent(context, BrioPlaybackService::class.java))
                } catch (_: Exception) {
                    // MediaController binding handles service startup
                }
            }
            val controller = mediaController
            if (controller != null && (controller.currentMediaItem?.mediaId == currentVideoId || currentVideoId.isEmpty())) {
                controller.prepare()
                controller.playWhenReady = true
                controller.play()
            }
            call.resolve()
        }
    }

    @PluginMethod
    fun seekTo(call: PluginCall) {
        val positionMs = call.getDouble("positionMs")?.toLong() ?: 0L
        bridge.executeOnMainThread {
            mediaController?.seekTo(positionMs)
            call.resolve()
        }
    }

    @PluginMethod
    fun setVolume(call: PluginCall) {
        val vol = (call.getDouble("volume") ?: 1.0).toFloat().coerceIn(0f, 1f)
        bridge.executeOnMainThread {
            BrioPlaybackService.instance?.setUserVolume(vol)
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
                ret.put("videoId", playbackPrefs.getString("videoId", "") ?: "")
                ret.put("positionSec", playbackPrefs.getLong("positionMs", 0L) / 1000.0)
                ret.put("durationSec", 0.0)
            } else {
                val state = when {
                    controller.playbackState == Player.STATE_ENDED -> 0
                    controller.isPlaying -> 1
                    else -> 2
                }
                val videoId = controller.currentMediaItem?.mediaId?.takeIf { it.isNotEmpty() }
                    ?: currentVideoId.takeIf { it.isNotEmpty() }
                    ?: playbackPrefs.getString("videoId", "")
                    ?: ""
                ret.put("state", state)
                ret.put("videoId", videoId)
                ret.put("positionSec", controller.currentPosition / 1000.0)
                ret.put("durationSec", if (controller.duration > 0) controller.duration / 1000.0 else 0.0)
            }
            call.resolve(ret)
        }
    }

    @PluginMethod
    fun getYouTubeSessionStatus(call: PluginCall) {
        val cookies = sessionPrefs.getString("cookies", "") ?: ""
        val connected = Regex("(?:^|; )(?:SAPISID|__Secure-3PAPISID)=([^;]+)").containsMatchIn(cookies)
        call.resolve(JSObject().apply { put("connected", connected) })
    }

    @PluginMethod
    fun clearYouTubeSession(call: PluginCall) {
        sessionPrefs.edit().clear().apply()
        CookieManager.getInstance().removeAllCookies(null)
        CookieManager.getInstance().flush()
        call.resolve()
    }

    @PluginMethod
    fun connectYouTubeSession(call: PluginCall) {
        bridge.executeOnMainThread {
            val hostActivity = activity ?: run {
                call.reject("Activity unavailable")
                return@executeOnMainThread
            }
            val dialog = Dialog(hostActivity, android.R.style.Theme_DeviceDefault_NoActionBar_Fullscreen)
            val container = FrameLayout(hostActivity)
            val webView = WebView(hostActivity).apply {
                setBackgroundColor(android.graphics.Color.WHITE)
                settings.javaScriptEnabled = true
                settings.domStorageEnabled = true
                settings.userAgentString =
                    "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
            }
            CookieManager.getInstance().setAcceptCookie(true)
            CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true)

            val progressBar = ProgressBar(hostActivity, null, android.R.attr.progressBarStyleHorizontal).apply {
                isIndeterminate = true
                layoutParams = FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    12,
                    Gravity.TOP
                )
            }
            val closeButton = ImageButton(hostActivity).apply {
                setImageResource(android.R.drawable.ic_menu_close_clear_cancel)
                setBackgroundColor(0xAA000000.toInt())
                setColorFilter(android.graphics.Color.WHITE)
                contentDescription = "Close"
                val size = (44 * resources.displayMetrics.density).toInt()
                val margin = (16 * resources.displayMetrics.density).toInt()
                layoutParams = FrameLayout.LayoutParams(size, size, Gravity.TOP or Gravity.END).apply {
                    topMargin = margin * 2
                    marginEnd = margin
                }
            }

            var resolved = false
            closeButton.setOnClickListener {
                dialog.dismiss()
            }
            webView.webChromeClient = object : WebChromeClient() {
                override fun onProgressChanged(view: WebView?, newProgress: Int) {
                    progressBar.visibility = if (newProgress >= 100) android.view.View.GONE else android.view.View.VISIBLE
                }
            }
            webView.webViewClient = object : WebViewClient() {
                override fun onPageFinished(view: WebView, url: String) {
                    if (!url.contains("music.youtube.com")) return
                    val cookies = CookieManager.getInstance().getCookie("https://music.youtube.com") ?: return
                    if (!Regex("(?:^|; )(?:SAPISID|__Secure-3PAPISID)=([^;]+)").containsMatchIn(cookies)) return
                    view.evaluateJavascript("document.documentElement.outerHTML") { htmlJson ->
                        val html = htmlJson.trim('"').replace("\\u003C", "<").replace("\\\"", "\"")
                        val visitor = Regex("visitorData\\\"?:\\\"([^\\\"]+)").find(html)?.groupValues?.getOrNull(1) ?: ""
                        sessionPrefs.edit().putString("cookies", cookies).putString("visitorData", visitor).apply()
                        resolved = true
                        dialog.dismiss()
                        call.resolve(JSObject().apply { put("connected", true) })
                    }
                }
            }

            container.addView(webView, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
            container.addView(progressBar)
            container.addView(closeButton)
            dialog.setContentView(container)
            dialog.setOnDismissListener {
                webView.destroy()
                if (!resolved) {
                    call.resolve(JSObject().apply { put("connected", false) })
                }
            }
            dialog.show()
            webView.loadUrl("https://music.youtube.com")
        }
    }

    private fun sha1(value: String): String {
        return MessageDigest.getInstance("SHA-1").digest(value.toByteArray(StandardCharsets.UTF_8))
            .joinToString("") { "%02x".format(it) }
    }

    @PluginMethod
    fun signInViaBrowser(call: PluginCall) {
        val apiKey = call.getString("apiKey") ?: return call.reject("Missing apiKey")
        val authDomain = call.getString("authDomain") ?: return call.reject("Missing authDomain")
        val projectId = call.getString("projectId") ?: return call.reject("Missing projectId")
        val appId = call.getString("appId") ?: return call.reject("Missing appId")
        val rawAccent = call.getString("accentColor") ?: "#fda4af"
        val accentColor = if (Regex("^#[0-9a-fA-F]{6}$").matches(rawAccent)) rawAccent else "#fda4af"

        authExecutor.execute {
            try {
                activeAuthServer?.close()
            } catch (_: Exception) {
            }

            try {
                val server = ServerSocket(0, 10, InetAddress.getByName("127.0.0.1"))
                server.soTimeout = 120_000
                activeAuthServer = server
                val port = server.localPort

                bridge.executeOnMainThread {
                    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("http://localhost:$port/"))
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    context.startActivity(intent)
                }

                var resolved = false
                while (!resolved && !server.isClosed) {
                    val socket = server.accept()
                    socket.use { client ->
                        val reader = BufferedReader(InputStreamReader(client.getInputStream(), StandardCharsets.UTF_8))
                        val requestLine = reader.readLine() ?: return@use
                        var contentLength = 0
                        while (true) {
                            val headerLine = reader.readLine() ?: break
                            if (headerLine.isEmpty()) break
                            if (headerLine.lowercase().startsWith("content-length:")) {
                                contentLength = headerLine.substringAfter(":").trim().toIntOrNull() ?: 0
                            }
                        }

                        if (requestLine.startsWith("GET /")) {
                            val html = buildAuthHtml(apiKey, authDomain, projectId, appId, accentColor)
                            val bytes = html.toByteArray(StandardCharsets.UTF_8)
                            val out = client.getOutputStream()
                            out.write(
                                ("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: ${bytes.size}\r\nConnection: close\r\n\r\n")
                                    .toByteArray(StandardCharsets.UTF_8)
                            )
                            out.write(bytes)
                            out.flush()
                        } else if (requestLine.startsWith("POST /callback")) {
                            val buf = CharArray(contentLength.coerceAtMost(65536))
                            var read = 0
                            while (read < buf.size) {
                                val r = reader.read(buf, read, buf.size - read)
                                if (r == -1) break
                                read += r
                            }
                            val bodyJson = JSONObject(String(buf, 0, read))
                            val idToken = bodyJson.optString("idToken", "")
                            val accessToken = bodyJson.optString("accessToken", "")
                            val okBytes = """{"ok":true}""".toByteArray(StandardCharsets.UTF_8)
                            val out = client.getOutputStream()
                            out.write(
                                ("HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: ${okBytes.size}\r\nConnection: close\r\n\r\n")
                                    .toByteArray(StandardCharsets.UTF_8)
                            )
                            out.write(okBytes)
                            out.flush()

                            if (idToken.isNotEmpty()) {
                                resolved = true
                                bridge.executeOnMainThread {
                                    val returnIntent = Intent(context, MainActivity::class.java).apply {
                                        addFlags(
                                            Intent.FLAG_ACTIVITY_NEW_TASK or
                                                Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or
                                                Intent.FLAG_ACTIVITY_SINGLE_TOP
                                        )
                                    }
                                    context.startActivity(returnIntent)
                                }
                                Thread.sleep(500)
                                val ret = JSObject()
                                ret.put("idToken", idToken)
                                ret.put("accessToken", accessToken)
                                call.resolve(ret)
                            } else {
                                resolved = true
                                call.reject("Missing idToken from browser sign-in")
                            }
                        } else {
                            val out = client.getOutputStream()
                            out.write("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n".toByteArray(StandardCharsets.UTF_8))
                            out.flush()
                        }
                    }
                }
                server.close()
                if (activeAuthServer === server) activeAuthServer = null
            } catch (e: Exception) {
                call.reject(e.message ?: "Browser sign-in failed", e)
            }
        }
    }

    private fun buildAuthHtml(apiKey: String, authDomain: String, projectId: String, appId: String, accentColor: String): String {
        val cfg = JSONObject().apply {
            put("apiKey", apiKey)
            put("authDomain", authDomain)
            put("projectId", projectId)
            put("appId", appId)
        }.toString()

        return """
            <!doctype html>
            <html lang="en">
            <head>
              <meta charset="utf-8" />
              <meta name="viewport" content="width=device-width,initial-scale=1" />
              <title>Sign in to Brio</title>
              <style>
                body{margin:0;min-height:100dvh;background:#070709;color:#fafafa;font-family:system-ui,-apple-system,sans-serif;display:grid;place-items:center;padding:24px}
                .card{max-width:360px;width:100%;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.16);border-radius:24px;padding:28px;text-align:center}
                h1{font-size:20px;margin:0 0 8px}
                p{font-size:13px;color:rgba(250,250,250,.7);margin:0 0 20px}
                button{width:100%;height:46px;border-radius:999px;border:0;background:$accentColor;color:#070709;font-weight:700;font-size:14px;cursor:pointer}
                .err{color:$accentColor;font-size:12px;margin-top:12px}
              </style>
            </head>
            <body>
              <div class="card">
                <h1>Sign in to Brio</h1>
                <p>Continue with your Google account and you will return to the Brio app automatically.</p>
                <button id="btn">Continue with Google</button>
                <div id="msg" class="err"></div>
              </div>
              <script type="module">
                import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
                import { GoogleAuthProvider, getAuth, signInWithPopup } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
                const app = initializeApp($cfg);
                const auth = getAuth(app);
                const btn = document.getElementById('btn');
                const msg = document.getElementById('msg');
                btn.onclick = async () => {
                  btn.disabled = true;
                  btn.textContent = 'Opening Google...';
                  msg.textContent = '';
                  try {
                    const provider = new GoogleAuthProvider();
                    provider.addScope('https://www.googleapis.com/auth/youtube.readonly');
                    const res = await signInWithPopup(auth, provider);
                    const cred = GoogleAuthProvider.credentialFromResult(res);
                    await fetch('/callback', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ idToken: cred?.idToken || '', accessToken: cred?.accessToken || '' })
                    });
                    btn.textContent = 'Returning to Brio...';
                    window.location.href = 'dev.kridleapps.brio://auth';
                  } catch (e) {
                    btn.disabled = false;
                    btn.textContent = 'Continue with Google';
                    msg.textContent = e?.message || 'Sign-in failed';
                  }
                };
              </script>
            </body>
            </html>
        """.trimIndent()
    }

    override fun handleOnDestroy() {
        try {
            activeAuthServer?.close()
        } catch (_: Exception) {
        }
        executor.shutdownNow()
        prefetchExecutor.shutdownNow()
        authExecutor.shutdownNow()
        controllerFuture?.let { MediaController.releaseFuture(it) }
        super.handleOnDestroy()
    }
}
