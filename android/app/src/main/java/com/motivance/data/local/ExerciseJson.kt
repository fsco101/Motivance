package com.motivance.data.local

import com.motivance.domain.*
import org.json.JSONObject

object ExerciseJson {
    fun rules(r:ExerciseRules)=JSONObject().put("kind",r.kind.name).put("side",r.side.name).put("low",r.lowDegrees).put("high",r.highDegrees).put("target",r.targetRepetitions).put("confidence",r.confidence).put("stableFrames",r.stableFrames).put("minimumCycleMs",r.minimumCycleMs).put("maximumCycleMs",r.maximumCycleMs).put("peakHoldMs",r.peakHoldMs).put("maxTrunkLean",r.maxTrunkLeanDegrees).put("maxSpeed",r.maxSpeedDegreesPerSecond).put("version",r.version).put("prescription",r.prescriptionVersionId ?: JSONObject.NULL).put("demo",r.demo).put("measuredJoint",r.measuredJoint.name).put("focusJoint",r.focusJoint.name).apply {r.exerciseName?.let {put("exerciseName",it)}; if(r.bilateral) put("bilateral",true); r.sideSeconds?.let {put("sideSeconds",it)}
        r.guideView?.let {put("guideView",it.name)}; r.exerciseNameFil?.let {put("exerciseNameFil",it)}}.toString()
    /** Shown on the phone only; the server records none of them and the web never sends them. */
    private val DISPLAY_ONLY=listOf("guideView","exerciseNameFil")
    /** The recorded rules as ingest_session takes them: the saved rules without what is only for showing. */
    fun uploadRules(rulesJson:String)=JSONObject(rulesJson).apply {DISPLAY_ONLY.forEach {remove(it)}}
    fun rules(value:String):ExerciseRules {
        val j=JSONObject(value)
        val kind=ExerciseKind.valueOf(j.getString("kind"))
        // Rows saved before custom exercises have no measured joint; their kind fixes it.
        val measured=if(j.has("measuredJoint")) BodyJoint.valueOf(j.getString("measuredJoint")) else kind.measurementJoint
        return ExerciseRules(kind,BodySide.valueOf(j.getString("side")),j.getDouble("low"),j.getDouble("high"),j.getInt("target"),j.getDouble("confidence").toFloat(),j.getInt("stableFrames"),j.getLong("minimumCycleMs"),j.getLong("maximumCycleMs"),j.getLong("peakHoldMs"),j.getDouble("maxTrunkLean"),j.getDouble("maxSpeed"),j.getString("version"),if(j.isNull("prescription")) null else j.getString("prescription"),j.getBoolean("demo"),measured,if(j.has("focusJoint")) BodyJoint.valueOf(j.getString("focusJoint")) else measured,if(j.has("exerciseName")) j.getString("exerciseName") else null,
            bilateral=j.optBoolean("bilateral",false),sideSeconds=if(j.has("sideSeconds")) j.getInt("sideSeconds") else null,
            guideView=if(j.has("guideView")) GuideView.valueOf(j.getString("guideView")) else null,exerciseNameFil=if(j.has("exerciseNameFil")) j.getString("exerciseNameFil") else null)
    }
    fun snapshot(s:AssessmentSnapshot)=JSONObject().put("time",s.timestampMs).put("angle",s.angleDegrees ?: JSONObject.NULL).put("min",s.minimumDegrees ?: JSONObject.NULL).put("max",s.maximumDegrees ?: JSONObject.NULL).put("completed",s.completed).put("incomplete",s.incomplete).put("duration",s.durationMs).put("valid",s.validFrames).put("invalid",s.invalidFrames).put("reasons",JSONObject(s.failureReasons.mapKeys {it.key.name})).toString()
    fun snapshot(value:String):AssessmentSnapshot {
        val j=JSONObject(value)
        val reasons=j.optJSONObject("reasons")
        return AssessmentSnapshot(timestampMs=j.getLong("time"),angleDegrees=if(j.isNull("angle")) null else j.getDouble("angle"),minimumDegrees=if(j.isNull("min")) null else j.getDouble("min"),maximumDegrees=if(j.isNull("max")) null else j.getDouble("max"),completed=j.getInt("completed"),incomplete=j.getInt("incomplete"),durationMs=j.getLong("duration"),validFrames=j.getInt("valid"),invalidFrames=j.getInt("invalid"),failureReasons=reasons?.keys()?.asSequence()?.associate {RepFeedback.valueOf(it) to reasons.getInt(it)} ?: emptyMap())
    }
}
