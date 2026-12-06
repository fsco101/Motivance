package com.motivance.data.remote

import com.motivance.data.local.ExerciseJson
import com.motivance.designsystem.ownName
import com.motivance.domain.*
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class CustomExerciseJsonTest {
    private fun assignment(definition:String,algorithm:String="joint-angle-v1")=JSONArray("""[{"id":"assignment","patient_id":"patient","prescription_versions":[{"id":"version1","version":1,"side":"right","minimum_degrees":15,"maximum_degrees":80,"target_repetitions":6,"exercise_versions":{"id":"exercise-v1","algorithm_key":"$algorithm","definition":$definition}}]}]""")
    private val knee="""{"name":"Seated knee extension","measurement_convention":"2d_joint_degrees","measured_joint":"KNEE","instructions_en":"Sit tall."}"""

    @Test fun aCustomAssignmentKeepsItsNameAndJointThroughTheCache() {
        val cached=PrescriptionCache.decode("patient",assignment(knee),100).single()
        val rules=ExerciseJson.rules(cached.rulesJson)
        assertEquals(ExerciseKind.CUSTOM,rules.kind)
        assertEquals("Seated knee extension",rules.exerciseName)
        assertEquals(BodyJoint.KNEE,rules.measuredJoint)
        assertEquals(BodyJoint.KNEE,rules.focusJoint)
        assertEquals(rules,ExerciseJson.rules(ExerciseJson.rules(rules)))
    }

    private val neck="""{"name":"Seated neck side tilt","name_fil":"Pagkiling ng ulo sa gilid, nakaupo","measurement_convention":"2d_joint_degrees","measured_joint":"NECK","camera_view":"front","instructions_en":"Tilt."}"""

    @Test fun aBuiltInNeckExerciseKeepsItsViewAndFilipinoNameOffline() {
        val rules=ExerciseJson.rules(PrescriptionCache.decode("patient",assignment(neck),100).single().rulesJson)
        assertEquals(BodyJoint.NECK,rules.measuredJoint)
        assertEquals(GuideView.FRONT,rules.guideView)
        assertEquals("Pagkiling ng ulo sa gilid, nakaupo",rules.exerciseNameFil)
        assertEquals("Seated neck side tilt",rules.exerciseName)
        assertEquals(rules,ExerciseJson.rules(ExerciseJson.rules(rules)))
        val plain=ExerciseJson.rules(PrescriptionCache.decode("patient",assignment(neck.replace("\"front\"","\"above\"").replace("Pagkiling ng ulo sa gilid, nakaupo"," ")),100).single().rulesJson)
        assertNull(plain.guideView)
        assertNull(plain.exerciseNameFil)
    }

    /** Web uploads never carry these, so neither does the phone: both apps send the same recorded rules. */
    @Test fun uploadRulesDropDisplayFields() {
        val saved=ExerciseJson.rules(PrescriptionCache.decode("patient",assignment(neck),100).single().rulesJson)
        val stored=JSONObject(ExerciseJson.rules(saved))
        assertTrue(stored.has("guideView") && stored.has("exerciseNameFil"))
        val upload=ExerciseJson.uploadRules(stored.toString())
        assertFalse(upload.has("guideView")); assertFalse(upload.has("exerciseNameFil"))
        assertEquals(stored.keys().asSequence().toSet()-setOf("guideView","exerciseNameFil"),upload.keys().asSequence().toSet())
    }

    @Test fun aCustomAssignmentThatCannotBeMeasuredIsNotCached() {
        assertTrue(PrescriptionCache.decode("patient",assignment(knee.replace("KNEE","NOSE")),100).isEmpty())
        assertTrue(PrescriptionCache.decode("patient",assignment(knee.replace("\"measured_joint\":\"KNEE\",","")),100).isEmpty())
        assertTrue(PrescriptionCache.decode("patient",assignment(knee.replace("2d_joint_degrees","2d_flexion_degrees")),100).isEmpty())
        assertTrue(PrescriptionCache.decode("patient",assignment(knee.replace("Seated knee extension"," ")),100).isEmpty())
    }

    /** The server rejects any recorded rule that is JSON null, so a built-in exercise must omit the custom name entirely. */
    @Test fun builtInRulesCarryNoCustomName() {
        val json=JSONObject(ExerciseJson.rules(ExerciseRules(kind=ExerciseKind.SHOULDER_ABDUCTION)))
        assertFalse(json.has("exerciseName"))
        assertEquals("SHOULDER",json.getString("measuredJoint"))
    }

    @Test fun rulesSavedBeforeCustomExercisesStillLoad() {
        val old=JSONObject(ExerciseJson.rules(ExerciseRules(kind=ExerciseKind.SHOULDER_ABDUCTION)))
        old.remove("measuredJoint"); old.remove("focusJoint")
        val rules=ExerciseJson.rules(old.toString())
        assertEquals(BodyJoint.SHOULDER,rules.measuredJoint)
        assertEquals(BodyJoint.SHOULDER,rules.focusJoint)
    }

    private fun catalogue(vararg rows:String)=JSONArray("[${rows.joinToString(",")}]")
    private fun row(id:String,algorithm:String,definition:String,parent:String)="""{"id":"$id","algorithm_key":"$algorithm","definition":$definition,"exercises":$parent}"""

    @Test fun theCatalogueOffersBuiltInsAndTheTherapistsOwnExercises() {
        val rows=catalogue(row("elbow","elbow-flexion-v1","""{"name":"Elbow flexion"}""","""{"id":"e1","owner_id":null}"""),
            row("mine","joint-angle-v1",knee,"""{"id":"e2","owner_id":"therapist"}"""))
        val list=CatalogueJson.decode(rows,"therapist")
        assertEquals(listOf(true,true),list.map {it.selectable})
        val custom=list.single {it.custom}
        assertEquals(BodyJoint.KNEE,custom.joint)
        assertEquals("e2",custom.exerciseId)
        assertNull(list.single {!it.custom}.joint)
    }

    @Test fun retiredAndOtherTherapistsExercisesStayNamedButCannotBeChosen() {
        val rows=catalogue(row("retired","joint-angle-v1",knee,"null"),row("theirs","joint-angle-v1",knee,"""{"id":"e3","owner_id":"someone-else"}"""))
        val list=CatalogueJson.decode(rows,"therapist")
        assertEquals(listOf("retired","theirs"),list.map {it.id})
        assertTrue(list.none {it.selectable})
        assertTrue(list.all {it.name=="Seated knee extension"})
    }

    /** The same preset cases as the web's catalogue.test.ts. */
    private val suggested="""{"low_degrees":15,"high_degrees":30,"target_repetitions":5,"peak_hold_ms":2000,"max_trunk_lean_degrees":15,"minimum_cycle_ms":1000,"maximum_cycle_ms":30000}"""
    private fun preset(suggestion:String=suggested,reading:String="limited",filipino:String="Baba papunta sa dibdib, nakaupo")=
        """{"name":"Seated chin to chest","name_fil":"$filipino","measurement_convention":"2d_joint_degrees","measured_joint":"NECK","instructions_en":"Lower.","camera_view":"side","reading":"$reading","suggested":$suggestion}"""
    private fun presetRow(definition:String=preset(),owner:String="null")=catalogue(row("p","joint-angle-v1",definition,"""{"id":"e","owner_id":$owner}"""))

    @Test fun aBuiltInJointAngleExerciseIsNotCustom() {
        val item=CatalogueJson.decode(presetRow(),"therapist").single()
        assertFalse(item.custom); assertTrue(item.selectable)
        assertEquals(BodyJoint.NECK,item.joint); assertEquals(GuideView.SIDE,item.guideView)
        assertTrue(CatalogueJson.decode(presetRow(owner="\"therapist\""),"therapist").single().custom)
    }

    @Test fun readsTheSuggestedStartingValues() {
        assertEquals(SuggestedTargets(15.0,30.0,5,2000,15.0,1000,30000),CatalogueJson.decode(presetRow(),"t").single().suggested)
    }

    @Test fun ignoresASuggestionTheServerWouldRefuse() {
        for(bad in listOf(suggested.replace("\"high_degrees\":30","\"high_degrees\":25"),suggested.replace("\"low_degrees\":15","\"low_degrees\":\"15\""),
            suggested.replace("\"peak_hold_ms\":2000","\"peak_hold_ms\":-1"),suggested.replace("\"target_repetitions\":5","\"target_repetitions\":2.5"),suggested.replace("\"peak_hold_ms\":2000","\"peak_hold_ms\":2000.5"),
            suggested.replace("\"maximum_cycle_ms\":30000","\"maximum_cycle_ms\":1000"),"""{"low_degrees":15}""","\"x\"","null"))
            assertNull(bad,CatalogueJson.decode(presetRow(preset(bad)),"t").single().suggested)
    }

    @Test fun namesAPresetInFilipinoAndMarksLimitedReading() {
        val item=CatalogueJson.decode(presetRow(),"t").single()
        assertEquals("Seated chin to chest",item.name)
        assertEquals("Baba papunta sa dibdib, nakaupo",item.nameFil)
        assertTrue(item.limitedReading)
        assertEquals("Baba papunta sa dibdib, nakaupo",item.ownName(filipino=true))
        assertEquals("Seated chin to chest",item.ownName(filipino=false))
        assertEquals("Seated chin to chest",CatalogueJson.decode(presetRow(preset(filipino=" ")),"t").single().ownName(filipino=true))
        assertFalse(CatalogueJson.decode(presetRow(preset(reading="standard")),"t").single().limitedReading)
    }

    @Test fun unsupportedCatalogueRowsAreDropped() {
        val rows=catalogue(row("future","gait-v9","""{"name":"Gait"}""","""{"id":"e4","owner_id":null}"""),
            row("broken","joint-angle-v1",knee.replace("KNEE","NOSE"),"""{"id":"e5","owner_id":"therapist"}"""))
        assertTrue(CatalogueJson.decode(rows,"therapist").isEmpty())
    }
}
