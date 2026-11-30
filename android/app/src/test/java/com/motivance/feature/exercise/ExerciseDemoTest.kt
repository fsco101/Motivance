package com.motivance.feature.exercise

import com.motivance.R
import com.motivance.designsystem.ToastTone
import com.motivance.designsystem.Toaster
import com.motivance.domain.*
import kotlinx.coroutines.*
import kotlinx.coroutines.test.*
import org.junit.*
import org.junit.Assert.*
import java.io.IOException

/** #180: the patient's videos and choices on Android, kept on the account and on the phone. */
@OptIn(ExperimentalCoroutinesApi::class)
class ExerciseDemoTest {
    private val dispatcher=StandardTestDispatcher()
    @Before fun setup() {Dispatchers.setMain(dispatcher)}
    @After fun cleanup() {Dispatchers.resetMain()}
    private val video=DemoVideo("d1","t1","e1",1280,720,30_000,"t1/d1/media.mp4","t1/d1/preview.jpg","2026-11-30T00:00:00Z")

    private class Remote(var demos:List<ExerciseDemo>,var offline:Boolean=false,var refuse:Boolean=false):ExerciseDemoRepository {
        val saved=mutableListOf<String>()
        override suspend fun loadMyExerciseDemos():List<ExerciseDemo> {if(offline) throw IOException("offline"); return demos}
        override suspend fun setDemoChoice(exerciseId:String,choice:DemoChoice) {if(refuse) throw RemoteFailure(503); saved+="$exerciseId:${choice.wire}"}
        override suspend fun demoVideoLink(path:String,seconds:Int):String {if(offline) throw IOException("offline"); return "https://example.test/$path"}
    }
    private class Memory:ExerciseDemoCache {
        val values=mutableMapOf<String,List<ExerciseDemo>>()
        override fun read(owner:String)=values[owner]
        override fun write(owner:String,demos:List<ExerciseDemo>) {values[owner]=demos}
    }

    @Test fun theAccountsVideosAreKeptOnThePhoneForOffline()=runTest(dispatcher) {
        val cache=Memory()
        val vm=ExerciseDemoViewModel(Remote(listOf(ExerciseDemo("pv1","e1",video,null))),cache,Toaster())
        vm.configure("p1"); advanceUntilIdle()
        assertEquals("d1",vm.state.value["pv1"]?.video?.id)
        assertEquals(1,cache.values["p1"]?.size)
        val offline=ExerciseDemoViewModel(Remote(emptyList(),offline=true),cache,Toaster())
        offline.configure("p1"); advanceUntilIdle()
        assertEquals("d1",offline.state.value["pv1"]?.video?.id)
        // Without a connection there is no link, so the screen shows the animation and says why.
        assertNull(offline.link(video))
    }

    @Test fun choosingShowsAtOnceAndIsSavedOnTheAccount()=runTest(dispatcher) {
        val remote=Remote(listOf(ExerciseDemo("pv1","e1",video,null)));val cache=Memory()
        val vm=ExerciseDemoViewModel(remote,cache,Toaster())
        vm.configure("p1"); advanceUntilIdle()
        vm.choose("pv1",DemoChoice.ANIMATION)
        assertEquals(DemoChoice.ANIMATION,vm.state.value["pv1"]?.choice)
        advanceUntilIdle()
        assertEquals(listOf("e1:animation"),remote.saved)
        assertEquals(DemoChoice.ANIMATION,cache.values["p1"]?.single()?.choice)
    }

    @Test fun aFailedSaveGoesBackAndSaysSo()=runTest(dispatcher) {
        val toasts=Toaster()
        val vm=ExerciseDemoViewModel(Remote(listOf(ExerciseDemo("pv1","e1",video,DemoChoice.VIDEO)),refuse=true),Memory(),toasts)
        vm.configure("p1"); advanceUntilIdle()
        vm.choose("pv1",DemoChoice.ANIMATION); advanceUntilIdle()
        assertEquals(DemoChoice.VIDEO,vm.state.value["pv1"]?.choice)
        assertEquals(R.string.demo_source_save_failed,toasts.current.value?.message)
        assertEquals(ToastTone.ERROR,toasts.current.value?.tone)
    }
}
