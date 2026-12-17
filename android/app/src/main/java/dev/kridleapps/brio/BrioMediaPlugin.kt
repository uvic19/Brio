package dev.kridleapps.brio

import android.Manifest
import android.content.ComponentName
import android.content.Intent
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
import java.net.InetAddress
import java.net.ServerSocket
import java.net.URL
import java.nio.charset.StandardCharsets
import java.util.concurrent.ConcurrentLinkedDeque
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

@CapacitorPlugin(name = "BrioMedia")
class BrioMediaPlugin : Plugin() {
    private var controllerFuture: ListenableFuture<MediaController>? = null
    private var mediaController: MediaController? = null
    private val executor = Executors.newSingleThreadExecutor()
    private val authExecutor = Executors.newSingleThreadExecutor()
    private val loadGeneration = AtomicInteger(0)
    private val upcomingQueue = ConcurrentLinkedDeque<JSONObject>()
    private val autoPlayedHistory = ConcurrentLinkedDeque<String>()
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
    private var pendingMediaItem: Triple<MediaItem, Long, Boolean>? = null
    @Volatile
    private var activeAuthServer: ServerSocket? = null

    override fun load() {
        requestNotificationPermissionIfNeeded()
        BrioPlaybackService.onRemoteAction = { action ->
            val beforeTs = lastJsPlayAt
            val payload = JSObject()
            payload.put("action", action)
            notifyListeners("remoteCommand", payload)
            if (action == "next") {
                executor.execute {
                    Thread.sleep(350)
                    if (lastJsPlayAt == beforeTs && upcomingQueue.isNotEmpty()) {
                        advanceNativeQueue()
                    }
                }
            }
        }
        val serviceIntent = Intent(context, BrioPlaybackService::class.java)
        ContextCompat.startForegroundService(context, serviceIntent)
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
            }
            controller.addListener(object : Player.Listener {
                override fun onIsPlayingChanged(isPlaying: Boolean) {
                    val effectiveState = when {
                        controller.playbackState == Player.STATE_ENDED -> 0
                        isPlaying || controller.playWhenReady -> 1
                        else -> 2
                    }
                    emitPlaybackState(effectiveState)
                }

                override fun onPlaybackStateChanged(playbackState: Int) {
                    if (playbackState == Player.STATE_ENDED) {
                        emitPlaybackState(0)
                        if (upcomingQueue.isNotEmpty()) {
                            advanceNativeQueue()
                        }
                    } else if (playbackState == Player.STATE_READY && controller.playWhenReady) {
                        emitPlaybackState(1)
                    }
                }

                override fun onPlayerError(error: PlaybackException) {
                    val vid = currentVideoId
                    val nextAttempt = currentClientAttempt + 1
                    if (vid.isNotEmpty() && nextAttempt <= 2) {
                        currentClientAttempt = nextAttempt
                        val gen = loadGeneration.get()
                        executor.execute {
                            try {
                                val fallbackUrl = resolveAudioUrlForAttempt(vid, nextAttempt)
                                if (gen != loadGeneration.get()) return@execute
                                val item = MediaItem.Builder()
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
        val payload = JSObject()
        payload.put("state", state)
        payload.put("positionSec", controller.currentPosition / 1000.0)
        payload.put("durationSec", if (controller.duration > 0) controller.duration / 1000.0 else 0.0)
        notifyListeners("playbackState", payload)
    }

    private fun fetchClientAudioUrl(videoId: String, clientName: String, clientVersion: String, userAgent: String, extraClient: JSONObject): String {
        val endpoint = URL("https://www.youtube.com/youtubei/v1/player?prettyPrint=false")
        val conn = (endpoint.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 10000
            readTimeout = 10000
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("User-Agent", userAgent)
        }

        val clientObj = JSONObject().apply {
            put("clientName", clientName)
            put("clientVersion", clientVersion)
            put("hl", "en")
            put("gl", "IN")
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
        if (status !in 200..299) throw IllegalStateException("Innertube HTTP $status")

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
            // Prefer standard AAC (mp4a.40.2) or Opus for maximum Android hardware decoder compatibility
            val codecBonus = if (mime.contains("mp4a.40.2") || mime.contains("opus")) 1_000_000 else 0
            val score = codecBonus + bitrate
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
            1 -> fetchClientAudioUrl(
                videoId,
                "ANDROID",
                "20.10.38",
                "com.google.android.youtube/20.10.38 (Linux; U; Android 14; en_US) gzip",
                JSONObject().apply {
                    put("androidSdkVersion", 34)
                    put("osName", "Android")
                    put("osVersion", "14")
                }
            )
            else -> fetchClientAudioUrl(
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
        }
    }

    private fun resolveIosAudioUrl(videoId: String): Pair<String, Int> {
        for (attempt in 0..2) {
            try {
                return resolveAudioUrlForAttempt(videoId, attempt) to attempt
            } catch (_: Exception) {
                // Try next Innertube client
            }
        }
        throw IllegalStateException("All Innertube clients failed for $videoId")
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

    private fun advanceNativeQueue() {
        val nextTrack = upcomingQueue.pollFirst() ?: return
        val nextId = nextTrack.optString("videoId", "")
        if (nextId.isEmpty()) return
        val title = nextTrack.optString("title", "Unknown Track")
        val artist = nextTrack.optString("artist", "Unknown Artist")
        val artwork = upgradeArtworkUrl(nextTrack.optString("artworkUrl", ""))
        autoPlayedHistory.addLast(nextId)
        startPlaybackInternal(nextId, null, title, artist, artwork, 0.0, true, null)
        val event = JSObject()
        event.put("videoId", nextId)
        notifyListeners("trackAutoAdvanced", event)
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
        call.resolve()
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
        startPlaybackInternal(videoId, explicitUrl, title, artist, artworkUrl, startSeconds, autoPlay, call)
    }

    private fun startPlaybackInternal(
        videoId: String,
        explicitUrl: String?,
        title: String,
        artist: String,
        artworkUrl: String?,
        startSeconds: Double,
        autoPlay: Boolean,
        call: PluginCall?
    ) {
        val gen = loadGeneration.incrementAndGet()
        currentVideoId = videoId
        currentStartMs = (startSeconds * 1000.0).toLong()
        currentAutoPlay = autoPlay

        executor.execute {
            try {
                val (streamUrl, attemptIdx) = if (!explicitUrl.isNullOrEmpty()) {
                    explicitUrl to 0
                } else {
                    resolveIosAudioUrl(videoId)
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
                    .setUri(streamUrl)
                    .setMediaMetadata(metadata)
                    .build()

                bridge.executeOnMainThread {
                    if (gen != loadGeneration.get()) return@executeOnMainThread
                    ContextCompat.startForegroundService(context, Intent(context, BrioPlaybackService::class.java))
                    val startMs = (startSeconds * 1000.0).toLong()
                    val controller = mediaController
                    if (controller == null) {
                        pendingMediaItem = Triple(mediaItem, startMs, autoPlay)
                    } else {
                        controller.setMediaItem(mediaItem, startMs)
                        controller.prepare()
                        controller.playWhenReady = autoPlay
                    }
                    call?.resolve()
                }
            } catch (e: Exception) {
                if (gen == loadGeneration.get()) {
                    call?.reject(e.message ?: "Failed to resolve audio stream", e)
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
                ret.put("videoId", currentVideoId)
                ret.put("positionSec", controller.currentPosition / 1000.0)
                ret.put("durationSec", if (controller.duration > 0) controller.duration / 1000.0 else 0.0)
            }
            call.resolve(ret)
        }
    }

    @PluginMethod
    fun signInViaBrowser(call: PluginCall) {
        val apiKey = call.getString("apiKey") ?: return call.reject("Missing apiKey")
        val authDomain = call.getString("authDomain") ?: return call.reject("Missing authDomain")
        val projectId = call.getString("projectId") ?: return call.reject("Missing projectId")
        val appId = call.getString("appId") ?: return call.reject("Missing appId")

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
                            val html = buildAuthHtml(apiKey, authDomain, projectId, appId)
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

    private fun buildAuthHtml(apiKey: String, authDomain: String, projectId: String, appId: String): String {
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
                button{width:100%;height:46px;border-radius:999px;border:0;background:#fda4af;color:#070709;font-weight:700;font-size:14px;cursor:pointer}
                .err{color:#fda4af;font-size:12px;margin-top:12px}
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
        authExecutor.shutdownNow()
        controllerFuture?.let { MediaController.releaseFuture(it) }
        super.handleOnDestroy()
    }
}
