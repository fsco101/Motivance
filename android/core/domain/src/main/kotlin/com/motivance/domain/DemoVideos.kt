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

/** What a patient follows for an exercise (#180). */
enum class DemoChoice(val wire:String) {VIDEO("video"),ANIMATION("animation");
    companion object {fun of(value:String?)=entries.firstOrNull {it.wire==value}}
}

/** For one prescription: its own therapist's video and the patient's choice for that exercise. */
data class ExerciseDemo(val prescriptionVersionId:String,val exerciseId:String,val video:DemoVideo,val choice:DemoChoice?)

/** Which demonstration shows, whether the choice is offered, and whether to say the video cannot play. */
data class DemoShown(val shown:DemoChoice,val offer:Boolean,val unavailable:Boolean)

/**
 * Which demonstration an exercise shows (#180; demoSource on the web). With no therapist video, the animation, and nothing to choose.
 * With one, the patient's choice for that exercise, or the video until they choose. A video that cannot play gives way to the
 * animation, with a line saying why unless the patient chose the animation anyway.
 */
fun demoSource(hasVideo:Boolean,choice:DemoChoice?,playable:Boolean):DemoShown {
    if(!hasVideo) return DemoShown(DemoChoice.ANIMATION,offer=false,unavailable=false)
    val wanted=choice ?: DemoChoice.VIDEO
    if(wanted==DemoChoice.VIDEO && !playable) return DemoShown(DemoChoice.ANIMATION,offer=true,unavailable=true)
    return DemoShown(wanted,offer=true,unavailable=false)
}

/** The patient's side: the videos for their prescriptions, and their choices. */
interface ExerciseDemoRepository {
    suspend fun loadMyExerciseDemos():List<ExerciseDemo>
    suspend fun setDemoChoice(exerciseId:String,choice:DemoChoice)
    /** The same link as [DemoVideoRepository.demoVideoLink]; one class answers both, so only that one names the default. */
    suspend fun demoVideoLink(path:String,seconds:Int):String
}
