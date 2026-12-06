package com.motivance.data.remote

import com.motivance.domain.BodyJoint
import com.motivance.domain.CatalogueExercise
import com.motivance.domain.GuideView
import com.motivance.domain.SuggestedTargets
import org.json.JSONArray
import org.json.JSONObject

/** The therapist's exercise list. The embedded parent row is hidden by row-level security once an exercise is retired. */
internal object CatalogueJson {
    const val CUSTOM_ALGORITHM="joint-angle-v1"
    const val SELECT="id,algorithm_key,definition,exercises(id,owner_id)"
    private val supported=setOf("elbow-flexion-v1","shoulder-abduction-v1",CUSTOM_ALGORITHM)

    fun joint(definition:JSONObject)=runCatching {BodyJoint.valueOf(definition.optString("measured_joint"))}.getOrNull()
    /** A built-in exercise's `camera_view`, as the guide character shows it (the web's session/rules.ts reads it the same way). */
    fun guideView(definition:JSONObject)=when(definition.optString("camera_view")) {"front" -> GuideView.FRONT; "side" -> GuideView.SIDE; else -> null}

    /**
     * A built-in exercise's `suggested` targets, or null unless every value is a number publish_prescription would accept,
     * so a filled-in form can always be saved. Mirrors readSuggested in the web's data/catalogue.ts.
     */
    fun suggested(definition:JSONObject):SuggestedTargets? {
        val v=definition.optJSONObject("suggested") ?: return null
        val keys=listOf("low_degrees","high_degrees","target_repetitions","peak_hold_ms","max_trunk_lean_degrees","minimum_cycle_ms","maximum_cycle_ms")
        val n=keys.map {key -> (v.opt(key) as? Number)?.toDouble()?.takeIf {it.isFinite()} ?: return null}
        val (low,high,repetitions,hold,lean)=n; val minimum=n[5]; val maximum=n[6]
        val whole={x:Double -> x==Math.floor(x)}
        if(low<0 || high>180 || high<=low+10 || !whole(repetitions) || repetitions !in 1.0..1000.0 || minimum !in 100.0..30000.0 || maximum<=minimum || maximum>300000
            || hold !in 0.0..5000.0 || lean !in 0.0..90.0 || !whole(hold) || !whole(minimum) || !whole(maximum)) return null
        return SuggestedTargets(low,high,repetitions.toInt(),hold.toLong(),lean,minimum.toLong(),maximum.toLong())
    }

    fun decode(rows:JSONArray,account:String):List<CatalogueExercise> = (0 until rows.length()).mapNotNull {index ->
        val row=rows.getJSONObject(index)
        val algorithm=row.getString("algorithm_key")
        val definition=row.getJSONObject("definition")
        val angle=algorithm==CUSTOM_ALGORITHM
        val measured=if(angle) joint(definition) else null
        if(algorithm !in supported || (angle && measured==null)) return@mapNotNull null
        val parent=row.optJSONObject("exercises")
        val owner=parent?.takeUnless {it.isNull("owner_id")}?.getString("owner_id")
        // A retired exercise's owner is hidden with its parent row; only therapists retire exercises, so it stays custom.
        CatalogueExercise(row.getString("id"),definition.optString("name",algorithm),algorithm,definition.optString("instructions_en"),
            parent?.optString("id").orEmpty(),angle && (parent==null || owner!=null),parent!=null && (owner==null || owner==account),measured,
            suggested(definition),definition.optString("reading")=="limited",definition.optString("name_fil").trim(),guideView(definition))
    }
}
