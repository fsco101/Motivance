package com.motivance.feature.guide

import com.motivance.domain.UserRole
import org.junit.Assert.*
import org.junit.Test

class GuideRoutesTest {
    @Test fun everySignedInRoleButTheAdministratorHasTheGuide() {
        for(role in UserRole.entries) {
            assertEquals(role.name,role!=UserRole.ADMIN,guideShown("HOME",role,true))
            assertFalse(role.name,guideShown("HOME",role,false))
        }
    }
    @Test fun staysOffFormsConversationsAndTheCamera() {
        for(route in listOf("CAMERA","SETUP","CHECK_COMPLETE","CONVERSATION","BOOK","MOVE","ASSIGN","PLAN_SCHEDULE","AUTH","LANDING","ADMIN")) assertFalse(route,guideShown(route,UserRole.PATIENT,true))
    }
}
