package com.motivance.data.local

import android.content.Context
import androidx.room.Room
import androidx.room.withTransaction
import com.motivance.domain.*
import dagger.hilt.android.qualifiers.ApplicationContext
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton
import org.json.JSONObject

@Singleton class SessionStore internal constructor(val database:SessionDatabase,private val filesRoot:java.io.File?=null) {
    @Inject constructor(@ApplicationContext context:Context):this(Room.databaseBuilder(context,SessionDatabase::class.java,"motivance-sessions.db").addMigrations(*SessionMigrations.ALL).build(),context.filesDir)
    val dao=database.sessions()
    suspend fun recover(owner:String)=dao.interruptDrafts(owner,System.currentTimeMillis())
    /** Whether [owner] finished a prescribed session on this phone since [since], uploaded or not. */
    suspend fun exercisedSince(owner:String,since:Long)=dao.prescribedSince(owner,since)>0
    suspend fun save(owner:String,id:String,rules:ExerciseRules,snapshot:AssessmentSnapshot,startedAt:Long,status:String) {
        require(owner.isNotBlank()); UUID.fromString(id)
        require(status in setOf("DRAFT","INTERRUPTED","COMPLETED"))
        require(snapshot.completed>=0 && snapshot.incomplete>=0 && snapshot.durationMs>=0)
        database.withTransaction {
            val old=dao.get(owner,id)
            if(old?.status=="COMPLETED") return@withTransaction
            check(old==null || (ExerciseJson.rules(old.rulesJson)==rules && old.startedAt==startedAt)) { "Session prescription is immutable" }
            // IDs are global: never overwrite another account's record on collision.
            val conflict=database.openHelper.readableDatabase.query("SELECT ownerId FROM local_sessions WHERE id=?",arrayOf(id)).use { it.moveToFirst() && it.getString(0)!=owner }
            check(!conflict)
            val now=System.currentTimeMillis()
            val grant=if(rules.demo) null else if(old!=null) old.consentId else dao.latestConsent(owner)?.takeIf {it.event=="granted" && it.occurredAt<=startedAt}?.id
            require(rules.demo || grant!=null) {"Recording consent is required before a prescribed session"}
            val row=LocalSession(id,owner,ExerciseJson.rules(rules),ExerciseJson.snapshot(snapshot),status,startedAt,now,if(status=="COMPLETED") now else null,grant)
            dao.put(row)
            if(status=="COMPLETED") {
                val payload=JSONObject().put("schemaVersion",2).put("consentId",grant ?: JSONObject.NULL).put("sessionId",id).put("ownerId",owner).put("rules",ExerciseJson.uploadRules(row.rulesJson)).put("metrics",JSONObject(row.snapshotJson)).put("startedAt",startedAt).put("endedAt",now).toString()
                dao.enqueue(OutboxEntry(id,owner,if(rules.demo) "LOCAL_ONLY" else "PENDING",payload))
            }
        }
    }
    suspend fun cache(p:CachedPrescription) {
        require(p.ownerId.isNotBlank() && p.patientId==p.ownerId)
        val rules=ExerciseJson.rules(p.rulesJson)
        require(!rules.demo && rules.prescriptionVersionId==p.versionId && p.instructions.isNotBlank())
        dao.cache(p)
    }
    suspend fun replaceCache(owner:String,prescriptions:List<CachedPrescription>) {
        require(prescriptions.all {it.ownerId==owner})
        database.withTransaction { dao.clearPrescriptions(owner); prescriptions.forEach {cache(it)} }
    }
    /**
     * Unlike an exercise result, an unsent chat message is not kept for the next sign-in: its words should not stay on a phone
     * someone else may use, and the person can write it again.
     */
    suspend fun clearCacheOnLogout(owner:String) {
        database.withTransaction { dao.clearPrescriptions(owner); dao.clearChat(owner); dao.interruptDrafts(owner,System.currentTimeMillis()) }
        // The phone's copies of chat photos and videos, and any waiting to be sent, go with the account. Owner IDs are UUIDs, so these stay inside the folders.
        if(runCatching {UUID.fromString(owner)}.isSuccess) filesRoot?.let {root -> listOf("chat-media","chat-outbox").forEach {java.io.File(root,"$it/$owner").deleteRecursively()}}
    }
    /**
     * Adopts a withdrawal made on the web. Without this, [recordConsent] would keep returning the old grant, and the server
     * would reject the session on upload. Stored as already synced, because it came from the server.
     */
    suspend fun reconcileConsent(owner:String,server:ServerConsent)=database.withTransaction {
        val local=dao.latestConsent(owner)
        if(server.withdrawsLocalGrant(local?.event,local?.occurredAt)) dao.consent(LocalConsent(server.id,owner,"withdrawn","movement-summary-v1",server.occurredAt,"SYNCED"))
    }
    suspend fun recordConsent(owner:String,granted:Boolean):LocalConsent=database.withTransaction {
        require(owner.isNotBlank())
        val previous=dao.latestConsent(owner)
        if(granted && previous?.event=="granted") return@withTransaction previous
        val event=LocalConsent(UUID.randomUUID().toString(),owner,if(granted) "granted" else "withdrawn","movement-summary-v1",maxOf(System.currentTimeMillis(),(previous?.occurredAt ?: 0)+1))
        dao.consent(event); event
    }
}
