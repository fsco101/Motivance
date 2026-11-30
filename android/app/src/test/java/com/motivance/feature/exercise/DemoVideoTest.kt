package com.motivance.feature.exercise

import com.motivance.R
import com.motivance.data.local.ChatMediaStore
import com.motivance.data.local.MediaProblem
import com.motivance.designsystem.ToastTone
import com.motivance.designsystem.Toaster
import com.motivance.domain.*
import kotlinx.coroutines.*
import kotlinx.coroutines.test.*
import org.junit.*
import org.junit.Assert.*
import java.io.IOException

/** #178: a therapist's own demonstration video on Android, the same cases as the web's plan.test.ts and demo-videos.spec.ts. */
@OptIn(ExperimentalCoroutinesApi::class)
class DemoVideoTest {
    private val dispatcher=StandardTestDispatcher()
    @Before fun setup() {Dispatchers.setMain(dispatcher)}
    @After fun cleanup() {Dispatchers.resetMain()}

    @Test fun aVideoIsMade720pAtMostAndKeepsItsFirstTwoMinutes() {
        assertEquals(VideoPlan(1280,720,60_000,false),demoVideoPlan(1920,1080,60_000))
        assertEquals(VideoPlan(720,1280,60_000,false),demoVideoPlan(1080,1920,60_000))
        assertEquals(VideoPlan(640,480,10_000,false),demoVideoPlan(640,480,10_000))
        assertEquals(VideoPlan(1280,720,DemoVideoLimits.VIDEO_MS,true),demoVideoPlan(1280,720,300_000))
        assertThrows(IllegalArgumentException::class.java) {demoVideoPlan(0,720,1000)}
    }

    private class Remote(var refuse:String?=null,var offline:Boolean=false):DemoVideoRepository {
        val calls=mutableListOf<String>()
        var videos=listOf<DemoVideo>()
        private fun video(id:String,exercise:String)=DemoVideo(id,"t1",exercise,1280,720,45_000,"t1/$id/media.mp4","t1/$id/preview.jpg","2026-11-30T00:00:00Z")
        override suspend fun loadDemoVideos():List<DemoVideo> {calls+="list"; return videos}
        override suspend fun startDemoVideo(id:String,exerciseId:String,width:Int,height:Int,durationMs:Long):MediaPlaces {
            if(offline) throw IOException("offline")
            calls+="start:$exerciseId:${width}x$height:$durationMs"; return MediaPlaces("t1/$id/media.mp4","t1/$id/preview.jpg")
        }
        override suspend fun uploadDemoFile(path:String,file:String,mime:String) {calls+="upload:${path.substringAfterLast('/')}:$mime"}
        override suspend fun publishDemoVideo(id:String):DemoVideo {
            refuse?.let {throw RemoteFailure(400,it)}
            calls+="publish"; return video(id,"e1").also {videos=listOf(it)}
        }
        override suspend fun removeDemoVideo(exerciseId:String) {calls+="remove:$exerciseId"; videos=videos.filter {it.exerciseId!=exerciseId}}
        override suspend fun demoVideoLink(path:String,seconds:Int)="https://example.test/$path"
    }
    private class Media(val problem:String?=null):ChatMediaStore {
        val discarded=mutableListOf<String>()
        override suspend fun prepare(owner:String,uri:String,onProgress:(Float)->Unit)=throw UnsupportedOperationException()
        override suspend fun prepareDemoVideo(owner:String,uri:String,onProgress:(Float)->Unit):MediaDraft {
            problem?.let {throw MediaProblem(it)}
            onProgress(.5f)
            return MediaDraft(MediaKind.VIDEO,"/tmp/demo.mp4","video/mp4","/tmp/demo.jpg",1280,720,45_000)
        }
        override suspend fun read(path:String)=ByteArray(0)
        override suspend fun keep(owner:String,id:String,draft:MediaDraft) {}
        override suspend fun discard(draft:MediaDraft) {discarded+=draft.file}
        override suspend fun copy(owner:String,id:String,attachment:Attachment,preview:Boolean,link:suspend (String)->String):String?=null
    }

    @Test fun uploadingPreparesSendsBothFilesThenPublishesInPlaceOfTheOldOne()=runTest(dispatcher) {
        val remote=Remote();val media=Media();val toasts=Toaster()
        val vm=DemoVideoViewModel(remote,media,toasts)
        vm.configure("t1"); advanceUntilIdle()
        assertEquals(emptyMap<String,DemoVideo>(),vm.state.value.videos)
        vm.upload("e1","content://picked/1")
        assertEquals("e1",vm.state.value.working?.exerciseId)
        advanceUntilIdle()
        assertEquals(listOf("list","start:e1:1280x720:45000","upload:media.mp4:video/mp4","upload:preview.jpg:image/jpeg","publish"),remote.calls)
        assertEquals("e1",vm.state.value.videos?.get("e1")?.exerciseId)
        assertNull(vm.state.value.working)
        assertEquals(listOf("/tmp/demo.mp4"),media.discarded)
        assertEquals(R.string.demo_saved,toasts.current.value?.message)
    }

    @Test fun eachFailureSaysWhyAndKeepsWhatWasThere()=runTest(dispatcher) {
        suspend fun failure(remote:Remote,media:Media):Pair<Int?,DemoVideoState> {
            val toasts=Toaster();val vm=DemoVideoViewModel(remote,media,toasts)
            vm.configure("t1"); advanceUntilIdle(); vm.upload("e1","content://picked/1"); advanceUntilIdle()
            assertEquals(ToastTone.ERROR,toasts.current.value?.tone)
            return toasts.current.value?.message to vm.state.value
        }
        assertEquals(R.string.demo_error_too_large,failure(Remote(refuse="demo_video_too_large"),Media()).first)
        assertEquals(R.string.demo_error_too_large,failure(Remote(),Media("chat_media_too_large")).first)
        assertEquals(R.string.demo_error_unreadable,failure(Remote(),Media("chat_media_unreadable")).first)
        assertEquals(R.string.demo_error_rate,failure(Remote(refuse="demo_video_rate_limited"),Media()).first)
        val (offline,state)=failure(Remote(offline=true),Media())
        assertEquals(R.string.demo_error_offline,offline)
        assertNull(state.working); assertEquals(emptyMap<String,DemoVideo>(),state.videos)
        assertEquals("e1",state.failed)
    }

    @Test fun removingTakesItAway()=runTest(dispatcher) {
        val remote=Remote().apply {videos=listOf(DemoVideo("v1","t1","e1",1280,720,1000,"m","p",""))}
        val toasts=Toaster();val vm=DemoVideoViewModel(remote,Media(),toasts)
        vm.configure("t1"); advanceUntilIdle()
        assertNotNull(vm.state.value.videos?.get("e1"))
        vm.remove("e1"); advanceUntilIdle()
        assertTrue(remote.calls.contains("remove:e1"))
        assertNull(vm.state.value.videos?.get("e1"))
        assertEquals(R.string.demo_removed,toasts.current.value?.message)
    }
}
