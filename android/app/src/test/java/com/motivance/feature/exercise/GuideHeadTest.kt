package com.motivance.feature.exercise

import androidx.compose.ui.geometry.Offset
import org.junit.Assert.*
import org.junit.Test

/** The head turns with the neck instead of sliding upright, as in the web's draw.test.ts. */
class GuideHeadTest {
    @Test fun anUprightOutlineIsOnlyScaledAndMirrored() {
        val place=uprightPlace(Offset(100f,50f),2f,-1,0.0)
        assertEquals(Offset(80f,70f),place(Offset(10f,10f)))
    }

    @Test fun aTiltTurnsTheTopOfTheOutlineTowardPlusX() {
        val place=uprightPlace(Offset(0f,0f),1f,1,90.0)
        // The top of the head (up is -y on screen) turns a quarter turn to +x.
        val top=place(Offset(0f,-10f))
        assertEquals(10f,top.x,1e-4f)
        assertEquals(0f,top.y,1e-4f)
    }
}
