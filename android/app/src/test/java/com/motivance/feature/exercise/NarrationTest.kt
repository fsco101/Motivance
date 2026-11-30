package com.motivance.feature.exercise

import com.motivance.R
import com.motivance.designsystem.Toaster
import com.motivance.domain.*
import kotlinx.coroutines.*
import kotlinx.coroutines.test.*
import org.junit.*
import org.junit.Assert.*
import java.util.Locale

/** #177: the voice-over language, narrated instructions and spoken guidance, the same cases as the web's narration.test.ts. */
@OptIn(ExperimentalCoroutinesApi::class)
class NarrationTest {
    private val dispatcher=StandardTestDispatcher()
    @Before fun setup() {Dispatchers.setMain(dispatcher)}
    @After fun cleanup() {Dispatchers.resetMain()}
    private val tagalog=Locale.forLanguageTag("fil-PH")

    @Test fun theVoiceFollowsTheAppUntilChosenThenKeepsTheChoice() {
        assertEquals("fil",VoiceLanguage.resolve(null,"fil"))
        assertEquals("en",VoiceLanguage.resolve(null,"en"))
        assertEquals("fil",VoiceLanguage.resolve(VoiceLanguage.TAGALOG,"en"))
        assertEquals("en",VoiceLanguage.resolve(VoiceLanguage.ENGLISH,"fil"))
    }

    @Test fun tagalogIsSpokenWhenChosenAndThePhoneHasIt() {
        assertEquals(CueVoice.Choice(tagalog,"fil"),CueVoice.choose("fil") {it==tagalog || it==Locale.US})
        assertEquals(CueVoice.Choice(Locale.US,"en"),CueVoice.choose("en") {it==tagalog || it==Locale.US})
    }

    @Test fun withoutATagalogVoiceItSpeaksEnglishAndSettingsSaySo() {
        assertEquals(CueVoice.Choice(Locale.US,"en"),CueVoice.choose("fil") {it==Locale.US})
        assertFalse(CueVoice.speaksTagalog {it==Locale.US})
        assertTrue(CueVoice.speaksTagalog {it==Locale.forLanguageTag("tl-PH")})
    }

    @Test fun cachedInstructionsAreReadInTheirOwnLanguage() {
        val both=ExerciseInstructions.of("English:\nBend your elbow.\n\nFilipino:\nIbaluktot ang siko.")
        assertEquals("Bend your elbow.",both.english); assertEquals("Ibaluktot ang siko.",both.tagalog)
        assertEquals("Ibaluktot ang siko.",both.forReading("fil")); assertEquals("Bend your elbow.",both.forReading("en"))
        val english=ExerciseInstructions.of("Bend your elbow.")
        assertEquals("Bend your elbow.",english.forReading("fil"))
        assertEquals("",ExerciseInstructions.of(" ").forReading("en"))
    }

    @Test fun aProblemIsSpokenOnceItHasLastedAMomentOnceEachTime() {
        val gate=GuidanceGate()
        assertNull(gate.update(TrackingQuality.NO_PERSON,0)); assertNull(gate.update(TrackingQuality.NO_PERSON,1000))
        assertEquals(TrackingQuality.NO_PERSON,gate.update(TrackingQuality.NO_PERSON,1500))
        assertNull(gate.update(TrackingQuality.NO_PERSON,9000)); assertNull(gate.update(TrackingQuality.READY,9500))
        gate.update(TrackingQuality.TRUNK_LEAN,10_000)
        assertEquals(TrackingQuality.TRUNK_LEAN,gate.update(TrackingQuality.TRUNK_LEAN,11_600))
    }

    @Test fun theSameProblemIsNotRepeatedWithinTenSecondsWhenTrackingFlickers() {
        val gate=GuidanceGate()
        gate.update(TrackingQuality.OUT_OF_FRAME,0)
        assertEquals(TrackingQuality.OUT_OF_FRAME,gate.update(TrackingQuality.OUT_OF_FRAME,1500))
        gate.update(TrackingQuality.READY,2000); gate.update(TrackingQuality.OUT_OF_FRAME,3000)
        assertNull(gate.update(TrackingQuality.OUT_OF_FRAME,5000))
        gate.update(TrackingQuality.READY,6000); gate.update(TrackingQuality.OUT_OF_FRAME,12_000)
        assertEquals(TrackingQuality.OUT_OF_FRAME,gate.update(TrackingQuality.OUT_OF_FRAME,13_600))
    }

    @Test fun readyPausedAndBriefStatesAreNeverSpoken() {
        val gate=GuidanceGate()
        listOf(TrackingQuality.READY,TrackingQuality.PAUSED,TrackingQuality.POSITIONING,TrackingQuality.OUTLIER).forEach {
            gate.update(it,0); assertNull(gate.update(it,5000))
        }
    }

    private class Remote(var stored:VoiceLanguage?=null):PreferenceRepository {
        val saved=mutableListOf<VoiceLanguage>()
        override suspend fun loadGuideFigure():GuideFigure?=null
        override suspend fun saveGuideFigure(figure:GuideFigure) {}
        override suspend fun loadVoiceLanguage()=stored
        override suspend fun saveVoiceLanguage(language:VoiceLanguage) {saved+=language; stored=language}
    }
    private class Memory:VoiceLanguageCache {
        val values=mutableMapOf<String,VoiceLanguage>()
        override fun read(owner:String)=values[owner]
        override fun write(owner:String,value:VoiceLanguage?) {if(value==null) values.remove(owner) else values[owner]=value}
    }

    @Test fun theChoiceIsKeptOnTheAccountAndThePhone()=runTest(dispatcher) {
        val remote=Remote(stored=VoiceLanguage.TAGALOG);val cache=Memory();val toasts=Toaster()
        val vm=VoiceLanguageViewModel(remote,cache,toasts)
        vm.configure("p1"); advanceUntilIdle()
        assertEquals(VoiceLanguage.TAGALOG,vm.state.value.chosen); assertEquals(VoiceLanguage.TAGALOG,cache.values["p1"])
        vm.choose(VoiceLanguage.ENGLISH); advanceUntilIdle()
        assertEquals(listOf(VoiceLanguage.ENGLISH),remote.saved); assertEquals(VoiceLanguage.ENGLISH,cache.values["p1"])
        assertEquals(R.string.voice_language_saved,toasts.current.value?.message)
    }
}
