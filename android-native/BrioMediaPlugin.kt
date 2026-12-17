package dev.kridleapps.brio

import android.content.ComponentName
import android.net.Uri
import androidx.core.content.ContextCompat
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.common.util.concurrent.ListenableFuture

@CapacitorPlugin(name = "BrioMedia")
class BrioMediaPlugin : Plugin() {
    private var controllerFuture: ListenableFuture<MediaController>? = null
    private var mediaController: MediaController? = null

    override fun load() {
        val sessionToken = SessionToken(context, ComponentName(context, BrioPlaybackService::class.java))
        controllerFuture = MediaController.Builder(context, sessionToken).buildAsync()
        controllerFuture?.addListener({
            mediaController = controllerFuture?.get()
        }, ContextCompat.getMainExecutor(context))
    }

    @PluginMethod
    fun playTrack(call: PluginCall) {
        val url = call.getString("url") ?: return call.reject("Stream URL is required")
        val title = call.getString("title") ?: "Unknown Track"
        val artist = call.getString("artist") ?: "Unknown Artist"
        val artworkUrl = call.getString("artworkUrl")

        val metadata = MediaMetadata.Builder()
            .setTitle(title)
            .setArtist(artist)
            .apply { if (!artworkUrl.isNullOrEmpty()) setArtworkUri(Uri.parse(artworkUrl)) }
            .build()

        val mediaItem = MediaItem.Builder()
            .setUri(url)
            .setMediaMetadata(metadata)
            .build()

        bridge.executeOnMainThread {
            mediaController?.apply {
                setMediaItem(mediaItem)
                prepare()
                play()
            }
            call.resolve()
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

    override fun handleOnDestroy() {
        controllerFuture?.let { MediaController.releaseFuture(it) }
        super.handleOnDestroy()
    }
}
