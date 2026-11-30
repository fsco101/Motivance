package com.motivance.domain

/**
 * Whether the animated demonstration shows a male or a female model (#179). The original drawing is the male model. Only the
 * model's look changes: what it demonstrates and what is measured are the same. Mirrors GuideFigure in web/src/features/exercise/guide/outline.ts.
 */
enum class GuideFigure {MALE,FEMALE;
    val wire get()=name.lowercase()
    companion object {fun of(value:String?)=entries.firstOrNull {it.wire==value}}
}

/** A patient's own choices kept on the account, so the phone and the web match. Mirrors web/src/data/preferences.ts. */
interface PreferenceRepository {
    /** Null until the patient chooses. */
    suspend fun loadGuideFigure():GuideFigure?
    suspend fun saveGuideFigure(figure:GuideFigure)
}
