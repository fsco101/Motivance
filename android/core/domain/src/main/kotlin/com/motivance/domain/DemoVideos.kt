package com.motivance.domain

/**
 * Therapist demonstration videos (#178): a therapist's own video for an exercise, beside the animated demonstration. The same limits
 * as the server's demo_video_* functions and DEMO_VIDEO in web/src/features/therapist/demo/plan.ts.
 */
object DemoVideoLimits {
    const val VIDEO=52_428_800L
    const val PREVIEW=204_800L
    /** The first two minutes are kept; a longer clip is cut there. */
    const val VIDEO_MS=120_000L
    /** About 2.5 Mbps at 720p keeps two minutes well inside 50 MB. */
    const val VIDEO_BITS=2_500_000
    const val LONG_SIDE=1280
    const val SHORT_SIDE=720
    const val LINK_SECONDS=300
}

/** A therapist's own video for one exercise. The server shows it only to them and their linked patients who have that exercise. */
data class DemoVideo(val id:String,val therapistId:String,val exerciseId:String,val width:Int,val height:Int,val durationMs:Long,
    val mediaPath:String,val previewPath:String,val publishedAt:String)

/** What a chosen video becomes: 720p and its first two minutes. Mirrors demoPlan on the web. */
fun demoVideoPlan(width:Int,height:Int,durationMs:Long):VideoPlan {
    require(width>0 && height>0 && durationMs>0) {"demo_video_invalid"}
    val size=fitWithin(width,height,DemoVideoLimits.LONG_SIDE,DemoVideoLimits.SHORT_SIDE)
    return VideoPlan(size.width,size.height,minOf(durationMs,DemoVideoLimits.VIDEO_MS),durationMs>DemoVideoLimits.VIDEO_MS+250)
}

interface DemoVideoRepository {
    /** Every demonstration video this account may watch: a therapist's own, or a patient's therapists' for their exercises. */
    suspend fun loadDemoVideos():List<DemoVideo>
    /** Step one: the server agrees to the file and names where it and its preview go. The same ID again is safe. */
    suspend fun startDemoVideo(id:String,exerciseId:String,width:Int,height:Int,durationMs:Long):MediaPlaces
    /** Sends a file from this device; one already there from an earlier try counts as stored. */
    suspend fun uploadDemoFile(path:String,file:String,mime:String)
    /** Step two, once both files are stored: shown in place of the therapist's earlier video. A file over its limit is refused. */
    suspend fun publishDemoVideo(id:String):DemoVideo
    suspend fun removeDemoVideo(exerciseId:String)
    /** A short-lived link to watch. */
    suspend fun demoVideoLink(path:String,seconds:Int=DemoVideoLimits.LINK_SECONDS):String
}
