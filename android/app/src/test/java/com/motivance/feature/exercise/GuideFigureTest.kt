package com.motivance.feature.exercise

import androidx.compose.ui.geometry.Offset
import com.motivance.R
import com.motivance.designsystem.Toaster
import com.motivance.designsystem.ToastTone
import com.motivance.domain.GuideFigure
import com.motivance.domain.PreferenceRepository
import com.motivance.domain.RemoteFailure
import kotlinx.coroutines.*
import kotlinx.coroutines.test.*
import org.junit.*
import org.junit.Assert.*

/** #179: the patient's choice of demonstration model, the same cases as the web's draw.test.ts and guide-figure.spec.ts. */
@OptIn(ExperimentalCoroutinesApi::class)
class GuideFigureTest {
    private val dispatcher=StandardTestDispatcher()
    @Before fun setup() {Dispatchers.setMain(dispatcher)}
    @After fun cleanup() {Dispatchers.resetMain()}

    private class Remote(var stored:GuideFigure?=null,var refuse:Boolean=false):PreferenceRepository {
        val saved=mutableListOf<GuideFigure>()
        override suspend fun loadGuideFigure()=stored
        override suspend fun saveGuideFigure(figure:GuideFigure) {if(refuse) throw RemoteFailure(503); saved+=figure; stored=figure}
        override suspend fun loadVoiceLanguage():com.motivance.domain.VoiceLanguage?=null
        override suspend fun saveVoiceLanguage(language:com.motivance.domain.VoiceLanguage) {}
    }
    private class Memory:GuideFigureCache {
        val values=mutableMapOf<String,GuideFigure>()
        override fun read(owner:String)=values[owner]
        override fun write(owner:String,figure:GuideFigure?) {if(figure==null) values.remove(owner) else values[owner]=figure}
    }

    @Test fun theOriginalDrawingIsTheMaleModelAndTheFemaleSharesItsJoints() {
        val male=GuideOutline.figure(GuideFigure.MALE);val female=GuideOutline.figure(GuideFigure.FEMALE)
        assertSame(GuideOutline.Hair,male.hair); assertSame(GuideOutline.Shirt,male.shirt); assertSame(GuideOutline.ProfileTorso,male.profileTorso)
        assertNull(male.hairBack); assertNull(male.ponytail)
        assertNotEquals(male.hair,female.hair); assertNotEquals(male.profileTorso,female.profileTorso)
        assertNotNull(female.hairBack); assertNotNull(female.ponytail)
        // The shirt keeps the same shoulders, so the arms, which hang from the same joints, meet it the same way.
        assertTrue(Offset(67f,168f) in female.shirt && Offset(-67f,168f) in female.shirt)
    }

    @Test fun theSameOutlinesAsTheWeb() {
        val female=GuideOutline.figure(GuideFigure.FEMALE)
        assertEquals(Offset(0f,-54f),female.hairBack!!.first())
        assertEquals(Offset(-30f,-34f),female.ponytail!!.first())
        assertEquals(Offset(47f,56f),female.profileTorso[3])
    }

    @Test fun showsTheMaleModelUntilChosenThenTheChoiceKeptOnThePhone()=runTest(dispatcher) {
        val cache=Memory().apply {values["p1"]=GuideFigure.FEMALE}
        val vm=GuideFigureViewModel(Remote(stored=GuideFigure.FEMALE),cache,Toaster())
        assertEquals(GuideFigure.MALE,vm.state.value.shown)
        vm.configure("p1")
        // Straight from the phone, before the server answers, so it works offline.
        assertEquals(GuideFigure.FEMALE,vm.state.value.shown)
        advanceUntilIdle()
        assertEquals(GuideFigure.FEMALE,vm.state.value.shown)
    }

    @Test fun theAccountsChoiceReplacesWhatThePhoneHad()=runTest(dispatcher) {
        val cache=Memory().apply {values["p1"]=GuideFigure.MALE}
        val vm=GuideFigureViewModel(Remote(stored=GuideFigure.FEMALE),cache,Toaster())
        vm.configure("p1"); advanceUntilIdle()
        assertEquals(GuideFigure.FEMALE,vm.state.value.chosen)
        assertEquals(GuideFigure.FEMALE,cache.values["p1"])
    }

    @Test fun choosingSavesItOnTheAccountAndThePhone()=runTest(dispatcher) {
        val remote=Remote();val cache=Memory();val toasts=Toaster()
        val vm=GuideFigureViewModel(remote,cache,toasts)
        vm.configure("p1"); advanceUntilIdle()
        vm.choose(GuideFigure.FEMALE)
        assertEquals(GuideFigure.FEMALE,vm.state.value.shown)
        advanceUntilIdle()
        assertEquals(listOf(GuideFigure.FEMALE),remote.saved)
        assertEquals(GuideFigure.FEMALE,cache.values["p1"])
        assertEquals(R.string.guide_figure_saved,toasts.current.value?.message)
    }

    @Test fun aFailedSaveGoesBackAndSaysSo()=runTest(dispatcher) {
        val cache=Memory();val toasts=Toaster()
        val vm=GuideFigureViewModel(Remote(refuse=true),cache,toasts)
        vm.configure("p1"); advanceUntilIdle()
        vm.choose(GuideFigure.FEMALE); advanceUntilIdle()
        assertEquals(GuideFigure.MALE,vm.state.value.shown)
        assertNull(cache.values["p1"])
        assertEquals(R.string.guide_figure_failed,toasts.current.value?.message)
        assertEquals(ToastTone.ERROR,toasts.current.value?.tone)
    }

    @Test fun anotherAccountOnThePhoneHasItsOwnChoice()=runTest(dispatcher) {
        val cache=Memory().apply {values["p1"]=GuideFigure.FEMALE}
        val vm=GuideFigureViewModel(Remote(),cache,Toaster())
        vm.configure("p1"); vm.configure("p2")
        assertEquals(GuideFigure.MALE,vm.state.value.shown)
        vm.configure(null)
        assertEquals(GuideFigure.MALE,vm.state.value.shown)
    }
}
