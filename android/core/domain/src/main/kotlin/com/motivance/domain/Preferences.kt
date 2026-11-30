package com.motivance.domain

/**
 * Whether the animated demonstration shows a male or a female model (#179). The original drawing is the male model. Only the
 * model's look changes: what it demonstrates and what is measured are the same. Mirrors GuideFigure in web/src/features/exercise/guide/outline.ts.
 */
enum class GuideFigure {MALE,FEMALE;
    val wire get()=name.lowercase()
    companion object {fun of(value:String?)=entries.firstOrNull {it.wire==value}}
}

/**
 * The language the voice-over speaks (#177), whatever language the app is shown in. Mirrors voiceLanguage in
 * web/src/features/exercise/coach/cues.ts.
 */
enum class VoiceLanguage(val code:String) {ENGLISH("en"),TAGALOG("fil");
    companion object {
        fun of(value:String?)=entries.firstOrNull {it.code==value}
        /** The language to speak: the patient's choice, or until they choose, the app's language as before. */
        fun resolve(chosen:VoiceLanguage?,appLanguage:String)=chosen?.code ?: if(appLanguage=="fil" || appLanguage=="tl") "fil" else "en"
    }
}

/** A patient's own choices kept on the account, so the phone and the web match. Mirrors web/src/data/preferences.ts. */
interface PreferenceRepository {
    /** Null until the patient chooses. */
    suspend fun loadGuideFigure():GuideFigure?
    suspend fun saveGuideFigure(figure:GuideFigure)
    /** Null until the patient chooses; the voice then follows the app's language. */
    suspend fun loadVoiceLanguage():VoiceLanguage?
    suspend fun saveVoiceLanguage(language:VoiceLanguage)
}
