package com.motivance.designsystem

import com.motivance.domain.*
import org.junit.Assert.assertEquals
import org.junit.Test

/** A built-in exercise is named in Filipino when the app is, as the web's data/patient.ts names it. */
class ExerciseNameTest {
    private val neck=ExerciseRules(kind=ExerciseKind.CUSTOM,measuredJoint=BodyJoint.NECK,exerciseName="Seated neck side tilt",
        exerciseNameFil="Pagkiling ng ulo sa gilid, nakaupo",lowDegrees=35.0,highDegrees=50.0)

    @Test fun filipinoNameInFilipinoOnly() {
        assertEquals("Pagkiling ng ulo sa gilid, nakaupo",neck.ownName(filipino=true))
        assertEquals("Seated neck side tilt",neck.ownName(filipino=false))
    }

    @Test fun aTherapistsOwnExerciseKeepsTheNameTheyGave() {
        assertEquals("Seated neck side tilt",neck.copy(exerciseNameFil=null).ownName(filipino=true))
        assertEquals("Seated neck side tilt",neck.copy(exerciseNameFil=" ").ownName(filipino=true))
    }
}
