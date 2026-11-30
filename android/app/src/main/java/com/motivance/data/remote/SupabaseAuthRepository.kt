package com.motivance.data.remote

import com.motivance.BuildConfig
import com.motivance.domain.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import org.json.JSONArray
import org.json.JSONObject
import javax.inject.Inject
import javax.inject.Singleton
import com.motivance.data.local.SessionStore
import com.motivance.data.local.SessionVault
import com.motivance.data.local.SessionSecrets
import java.io.IOException
import java.time.Instant
import java.time.OffsetDateTime

/** Authenticated GoTrue/PostgREST adapter with protected session persistence. */
@Singleton class SupabaseAuthRepository internal constructor(
    private val http: OkHttpClient,
    private val baseUrl: String,
    private val publicKey: String,
    private val allowLocalDevelopment: Boolean = BuildConfig.DEBUG,
    private val cache:SessionStore?=null,
    private val vault:SessionSecrets?=null,
) : AuthRepository, RehabilitationRepository, AdministrationRepository, BookingRepository, NotificationRepository, ChatRepository, SessionVideoRepository, ColleagueRepository, PreferenceRepository, DemoVideoRepository, ExerciseDemoRepository {
    @Inject constructor(store:SessionStore,vault:SessionVault) : this(OkHttpClient(), BuildConfig.SUPABASE_URL, BuildConfig.SUPABASE_PUBLISHABLE_KEY,BuildConfig.DEBUG,store,vault)
    private val mutex = Mutex()
    private var access: String? = null
    private var refreshToken: String? = null
    private var userId: String? = null
    private var cachedRoles:Set<UserRole> = emptySet()
    private var expiresAt=0L
    private fun clearSession() {access=null; refreshToken=null; userId=null; cachedRoles=emptySet(); vault?.clear()}
    private fun loadStored() {
        if(access!=null) return
        val stored=vault?.read() ?: return
        try {
            val j=JSONObject(stored); require(j.getString("backend")==baseUrl); access=j.getString("access_token"); refreshToken=j.getString("refresh_token"); userId=j.getString("id"); expiresAt=j.getLong("expires_at")
            cachedRoles=j.getJSONArray("roles").let { a -> (0 until a.length()).mapNotNull {UserRole.of(a.getString(it))}.toSet() }
        } catch(_:Exception) {clearSession()}
    }
    private suspend fun <T> authorized(owner:String?=null,action:suspend (String,String)->T):T=mutex.withLock {
        loadStored()
        val id=userId ?: throw RemoteFailure(401)
        if(owner!=null && id!=owner) throw RemoteFailure(401)
        val token=access ?: throw RemoteFailure(401)
        try {action(token,id)} catch(e:RemoteFailure) {
            if(e.status!=401) throw e
            try {accept(call("/auth/v1/token?grant_type=refresh_token",JSONObject().put("refresh_token",refreshToken)))}
            catch(refreshError:RemoteFailure) {if(refreshError.status in setOf(400,401)) clearSession(); throw RemoteFailure(if(refreshError.status==400) 401 else refreshError.status)}
            action(checkNotNull(access),id)
        }
    }
    /** Every request goes to HTTPS, or in a debug build to the local stack on port 54321, and never carries credentials in the address. */
    private fun requireSafeBase() {
        val url = baseUrl.toHttpUrlOrNull()
        val localDebug = allowLocalDevelopment && url?.scheme == "http" && url.host in setOf("localhost", "127.0.0.1", "10.0.2.2") && url.port == 54321
        check(url != null && (url.scheme == "https" || localDebug) && url.encodedUsername.isEmpty() && url.encodedPassword.isEmpty() && publicKey.isNotBlank()) { "Configure an HTTPS Supabase endpoint, or the debug-only local endpoint on port 54321." }
    }
    private suspend fun call(path: String, body: JSONObject?, bearer: String? = null, method: String = "POST"): String = withContext(Dispatchers.IO) {
        requireSafeBase()
        val builder = Request.Builder().url(baseUrl.trimEnd('/') + path).header("apikey", publicKey)
        if (bearer != null) builder.header("Authorization", "Bearer $bearer")
        if (method == "GET") builder.get() else builder.method(method, (body ?: JSONObject()).toString().toRequestBody("application/json".toMediaType()))
        http.newCall(builder.build()).execute().use { response ->
            if(!response.isSuccessful) {
                val failure=runCatching {JSONObject(response.body?.string().orEmpty())}.getOrNull()
                // Only known codes pass: other server messages can name tables and columns.
                val code=failure?.optString("code")?.takeIf {it in setOf("email_not_confirmed","otp_expired","over_email_send_rate_limit","weak_password","same_password","signup_disabled","provider_disabled")}
                    ?: failure?.optString("message")?.takeIf {it.startsWith("booking_") || it.startsWith("chat_") || it.startsWith("schedule_") || it.startsWith("video_")}
                throw RemoteFailure(response.code,code)
            }
            response.body?.string().orEmpty()
        }
    }
    private suspend fun accept(raw: String): UserSession {
        val value = JSONObject(raw)
        val token = value.getString("access_token")
        val id = value.getJSONObject("user").getString("id")
        val roles = JSONArray(call("/rest/v1/user_roles?select=role&user_id=eq.$id", null, token, "GET"))
        val mapped = (0 until roles.length()).mapNotNull { UserRole.of(roles.getJSONObject(it).getString("role")) }.toSet()
        access = token; refreshToken = value.getString("refresh_token"); userId = id
        cachedRoles=mapped; expiresAt=value.optLong("expires_at",System.currentTimeMillis()/1000+value.optLong("expires_in",3600))
        vault?.write(JSONObject().put("backend",baseUrl).put("id",id).put("access_token",token).put("refresh_token",refreshToken).put("expires_at",expiresAt).put("roles",JSONArray(mapped.map {it.name})).toString())
        return UserSession(id, mapped)
    }
    override suspend fun restoreSession():UserSession?=mutex.withLock {
        loadStored(); val id=userId ?: return@withLock null
        try {accept(call("/auth/v1/token?grant_type=refresh_token",JSONObject().put("refresh_token",refreshToken)))}
        // Offline, the stored account stays signed in even after the access token expires: server calls fail until the
        // connection returns, then renew the token once. Only the server refusing the refresh token signs the person out.
        catch(e:IOException) {if(!refreshToken.isNullOrBlank()) UserSession(id,cachedRoles) else null}
        catch(e:RemoteFailure) {if(e.status in setOf(400,401)) clearSession(); throw e}
    }
    override suspend fun signIn(email: String, password: String) = mutex.withLock { accept(call("/auth/v1/token?grant_type=password", JSONObject().put("email",email).put("password",password))) }
    /** Google's ID token for the Web client, with the raw nonce whose hash Google signed into it (#168). */
    override suspend fun signInWithGoogle(token:GoogleToken)=mutex.withLock {
        accept(call("/auth/v1/token?grant_type=id_token",JSONObject().put("provider","google").put("id_token",token.idToken).put("nonce",token.rawNonce)))
    }
    override suspend fun signInMethods()=authorized {token,_ -> readMethods(call("/rest/v1/rpc/my_sign_in",JSONObject(),token))}
    /** A disabled account reads null; it is signed out elsewhere, so nothing here holds it back. */
    private fun readMethods(raw:String):SignInMethods {
        val j=raw.trim().takeIf {it.startsWith("{")}?.let {JSONObject(it)} ?: return SignInMethods()
        return SignInMethods(j.optBoolean("password",true),j.optBoolean("google",false),j.optBoolean("profile_required",false))
    }
    override suspend fun setFirstPassword(newPassword:String) {require(newPassword.length>=8);authorized {token,_ -> call("/auth/v1/user",JSONObject().put("password",newPassword),token,"PUT")}}
    override suspend fun register(email: String, password: String) { call("/auth/v1/signup", JSONObject().put("email",email).put("password",password)) }
    private fun profileJson(p:PatientProfile)=JSONObject().put("username",p.username.trim()).put("first_name",p.firstName.trim()).put("last_name",p.lastName.trim())
        .put("gender",p.gender).put("birthdate",p.birthdate).put("address",p.address.trim()).put("contact",p.contact.trim()).put("consent",p.consent)
    private fun readProfile(j:JSONObject,email:String="")=PatientProfile(j.optString("username"),j.optString("full_name"),j.optString("gender"),j.optString("birthdate"),j.optString("address"),j.optString("contact"),null,j.optString("consented_at").isNotBlank(),email,if(j.isNull("first_name")) j.optString("full_name") else j.optString("first_name"),if(j.isNull("last_name")) "" else j.optString("last_name"))
    override suspend fun registerProfile(email:String,password:String,profile:PatientProfile) {
        require(profile.valid())
        call("/auth/v1/signup",JSONObject().put("email",email).put("password",password).put("data",JSONObject().put("patient_profile",profileJson(profile))))
    }
    override suspend fun loadProfile()=authorized {token,id ->
        val user=JSONObject(call("/auth/v1/user",null,token,"GET"))
        val rows=JSONArray(call("/rest/v1/patient_profiles?select=*&user_id=eq.$id",null,token,"GET"))
        val account=JSONArray(call("/rest/v1/profiles?select=photo_url&id=eq.$id",null,token,"GET"))
        val photo=if(account.length()>0) account.getJSONObject(0).text("photo_url") else null
        // If this cannot be read, Profile offers the usual password change, which still checks the current password.
        val methods=try {readMethods(call("/rest/v1/rpc/my_sign_in",JSONObject(),token))} catch(e:RemoteFailure) {if(e.status==401) throw e else SignInMethods()}
        (if(rows.length()>0) readProfile(rows.getJSONObject(0),user.getString("email")) else PatientProfile(email=user.getString("email")))
            .copy(photoUrl=photo,passwordSet=methods.password,googleLinked=methods.google)
    }
    override suspend fun saveProfile(profile:PatientProfile) {require(profile.valid());authorized {token,_ -> call("/rest/v1/rpc/save_my_profile",JSONObject().put("p_details",profileJson(profile)),token)} }
    override suspend fun uploadProfilePhoto(webp:ByteArray):String {
        require(webp.isNotEmpty() && webp.size<=MAX_PHOTO_BYTES)
        // 1. The database names a place in the caller's own folder and counts it against the hourly limit.
        val ticket=authorized {token,_ -> JSONObject(call("/rest/v1/rpc/start_profile_photo",JSONObject().put("p_mime",PHOTO_MIME),token))}
        val path=ticket.getString("path")
        check(ticket.getString("bucket")==AVATAR_BUCKET && PHOTO_PATH.matches(path) && path.endsWith(".webp"))
        require(webp.size<=ticket.optLong("limit",MAX_PHOTO_BYTES.toLong()))
        // 2. Store the file there under the signed-in session; Storage refuses anything over the bucket's limits.
        authorized {token,_ -> storage("/storage/v1/object/$AVATAR_BUCKET/$path",webp.toRequestBody(PHOTO_MIME.toMediaType()),token,upload=true,cacheControl=PHOTO_CACHE)}
        // 3. The database checks the stored file before saving it as the photo.
        return authorized {token,_ ->
            val raw=call("/rest/v1/rpc/set_my_profile_photo",JSONObject().put("p_path",path),token)
            JSONArray("[$raw]").getString(0)
        }
    }
    override suspend fun removeProfilePhoto() {authorized {token,_ -> call("/rest/v1/rpc/clear_my_profile_photo",JSONObject(),token)}}
    override suspend fun changePassword(currentPassword:String,newPassword:String) {require(newPassword.length>=8 && currentPassword!=newPassword);authorized {token,id ->
        val email=JSONObject(call("/auth/v1/user",null,token,"GET")).getString("email")
        val verified=call("/auth/v1/token?grant_type=password",JSONObject().put("email",email).put("password",currentPassword))
        require(JSONObject(verified).getJSONObject("user").getString("id")==id)
        call("/auth/v1/user",JSONObject().put("password",newPassword),JSONObject(verified).getString("access_token"),"PUT")
        accept(verified)
        Unit
    } }
    override suspend fun confirmRegistration(email: String, token: String) = mutex.withLock {
        accept(call("/auth/v1/verify", JSONObject().put("email",email).put("token",token.trim()).put("type","signup")))
    }
    override suspend fun resendConfirmation(email:String) {call("/auth/v1/resend",JSONObject().put("type","signup").put("email",email))}
    override suspend fun requestRecovery(email: String) { call("/auth/v1/recover", JSONObject().put("email",email)) }
    override suspend fun recover(email: String, token: String, newPassword: String) = mutex.withLock {
        val raw = call("/auth/v1/verify", JSONObject().put("email",email).put("token",token.trim()).put("type","recovery"))
        val recoveryToken = JSONObject(raw).getString("access_token")
        call("/auth/v1/user", JSONObject().put("password",newPassword), recoveryToken, "PUT")
        accept(raw)
    }
    override suspend fun refresh() = mutex.withLock {
        try { accept(call("/auth/v1/token?grant_type=refresh_token", JSONObject().put("refresh_token", checkNotNull(refreshToken)))) }
        catch (e: RemoteFailure) { if(e.status in setOf(400,401)) clearSession(); throw e }
    }
    override suspend fun signOut() = mutex.withLock {
        val old=access
        val account=userId
        clearSession()
        try { if(account!=null) cache?.clearCacheOnLogout(account) }
        finally { if (old != null) call("/auth/v1/logout",JSONObject(),old) }
        Unit
    }
    override suspend fun loadOverview() = authorized { token,id ->
        val profiles=JSONArray(call("/rest/v1/profiles?select=display_name&id=eq.$id",null,token,"GET"))
        val patients=JSONArray(call("/rest/v1/patients?select=id",null,token,"GET"))
        val sessions=JSONArray(call("/rest/v1/sessions?select=id,patient_id,started_at,status&order=started_at.desc&limit=20",null,token,"GET"))
        val assignments=JSONArray(call("/rest/v1/exercise_assignments?select=id,patient_id&active=eq.true",null,token,"GET"))
        WorkspaceOverview(
            displayName=if(profiles.length()>0) profiles.getJSONObject(0).optString("display_name") else "",
            patientIds=(0 until patients.length()).map { patients.getJSONObject(it).getString("id") }.filter { it!=id },
            sessions=(0 until sessions.length()).map { val s=sessions.getJSONObject(it); SessionSummary(s.getString("id"),s.getString("patient_id"),s.getString("started_at"),s.getString("status")) },
            assignments=(0 until assignments.length()).map { val a=assignments.getJSONObject(it); AssignmentSummary(a.getString("id"),a.getString("patient_id")) }
        )
    }
    override suspend fun loadWorkspace()=authorized { token,id ->
        // The patient's exercise list reads this cache, so it is downloaded first: nothing below can hold it back.
        if(cache!=null) {
            val details=JSONArray(call("/rest/v1/exercise_assignments?select=id,patient_id,exercise_schedules(id,starts_on,ends_on,rest_weekdays,rest_dates,cancelled_at),prescription_versions(id,version,parameters,side,minimum_degrees,maximum_degrees,target_repetitions,exercise_versions(id,algorithm_key,definition))&active=eq.true&patient_id=eq.$id",null,token,"GET"))
            cache.replaceCache(id,PrescriptionCache.decode(id,details,System.currentTimeMillis()))
            val consent=JSONArray(call("/rest/v1/consents?select=client_event_id,event,occurred_at&patient_id=eq.$id&consent_type=eq.movement-summary&client_event_id=not.is.null&order=occurred_at.desc&limit=1",null,token,"GET"))
            if(consent.length()>0) cache.reconcileConsent(id,consent.getJSONObject(0).let {ServerConsent(it.getString("client_event_id"),it.getString("event"),OffsetDateTime.parse(it.getString("occurred_at")).toInstant().toEpochMilli())})
        }
        val patients=JSONArray(call("/rest/v1/patients?select=id,profiles:profiles!patients_id_fkey(display_name,photo_url)",null,token,"GET"))
        val details=JSONArray(call("/rest/v1/patient_profiles?select=*",null,token,"GET"))
        val profileById=(0 until details.length()).map {details.getJSONObject(it)}.associate {it.getString("user_id") to readProfile(it)}
        val catalogue=JSONArray(call("/rest/v1/exercise_versions?select=${CatalogueJson.SELECT}&published=eq.true",null,token,"GET"))
        val assignments=JSONArray(call("/rest/v1/exercise_assignments?select=id,patient_id,therapist_id,schedule_id,prescription_versions(id,version,exercise_version_id,side,minimum_degrees,maximum_degrees,target_repetitions,parameters)&active=eq.true",null,token,"GET"))
        val requests=JSONArray(call("/rest/v1/data_requests?select=id,kind,status&order=created_at.desc",null,token,"GET"))
        fun <T> rows(a:JSONArray,convert:(JSONObject)->T)=(0 until a.length()).map {convert(a.getJSONObject(it))}
        RehabWorkspace(
            rows(patients) {val account=it.optJSONObject("profiles");val photo=account?.text("photo_url")
                LinkedPatient(it.getString("id"),account?.optString("display_name").orEmpty(),profileById[it.getString("id")]?.copy(photoUrl=photo),photo)},
            CatalogueJson.decode(catalogue,id),
            rows(assignments) {a -> val v=a.getJSONArray("prescription_versions"); if(v.length()==0) null else {
                val p=(0 until v.length()).map {v.getJSONObject(it)}.maxBy {it.getInt("version")}
                PrescriptionSummary(a.getString("id"),p.getString("id"),a.getString("patient_id"),p.getString("exercise_version_id"),p.getInt("version"),p.getString("side"),p.getDouble("minimum_degrees"),p.getDouble("maximum_degrees"),p.getInt("target_repetitions"),p.optJSONObject("parameters")?.toString() ?: "{}",
                    a.text("schedule_id"),a.optString("therapist_id"))
            }}.filterNotNull(),
            rows(requests) {PrivacyRequest(it.getString("id"),it.getString("kind"),it.getString("status"))})
    }
    override suspend fun loadAdministration(after:String?,search:String?)=authorized {token,_ ->
        val query=search?.trim()?.takeIf {it.isNotEmpty()}
        val accounts=JSONArray(call("/rest/v1/rpc/admin_accounts",JSONObject().put("p_after",after ?: JSONObject.NULL).put("p_search",query ?: JSONObject.NULL),token))
        val links=JSONArray(call("/rest/v1/rpc/admin_links",JSONObject(),token))
        val exercises=JSONArray(call("/rest/v1/exercises?select=id,code,active,exercise_versions(version,algorithm_key,definition)&order=code&limit=500",null,token,"GET"))
        val summary=JSONObject(call("/rest/v1/rpc/admin_summary",JSONObject(),token))
        val activity=auditPage(JSONArray(call("/rest/v1/rpc/admin_activity",JSONObject(),token)))
        val colleagueLinks=ColleagueJson.links(JSONArray(call("/rest/v1/rpc/admin_colleague_links",JSONObject(),token)))
        // Backend status is extra: if it cannot be read, the overview says so and everything else still works.
        val backend=try {BackendJson.status(JSONObject(call("/rest/v1/rpc/admin_backend",JSONObject(),token)))}
            catch(e:RemoteFailure) {if(e.status==401) throw e else null}
            catch(e:org.json.JSONException) {null}
        val rows=(0 until minOf(accounts.length(),ADMIN_PAGE)).map {val a=accounts.getJSONObject(it);val r=a.getJSONArray("roles")
            AdminAccount(a.getString("id"),a.optString("display_name"),a.getBoolean("active"),(0 until r.length()).map {r.getString(it)}.toSet(),
                a.text("email").orEmpty(),a.text("username"),a.text("created_at"),a.text("last_sign_in_at"),a.text("photo_url"))}
        AdminWorkspace(rows,(0 until links.length()).map {val l=links.getJSONObject(it)
                AdminLink(l.getString("therapist_id"),l.getString("patient_id"),l.getBoolean("active"),l.text("therapist_name").orEmpty(),l.text("patient_name").orEmpty(),
                    l.text("therapist_photo"),l.text("patient_photo"))},
            (0 until exercises.length()).map {val e=exercises.getJSONObject(it);val v=e.getJSONArray("exercise_versions");val latest=(0 until v.length()).map {v.getJSONObject(it)}.maxByOrNull {it.getInt("version")};val d=latest?.getJSONObject("definition")
                AdminExercise(e.getString("id"),e.getString("code"),e.getBoolean("active"),latest?.getInt("version") ?: 0,d?.optString("name").orEmpty(),d?.optString("instructions_en").orEmpty(),d?.optString("instructions_fil").orEmpty(),latest?.text("algorithm_key").orEmpty())},
            if(accounts.length()>ADMIN_PAGE) rows.last().id else null,
            AdminSummary(summary.optInt("accounts"),summary.optInt("disabled"),summary.optInt("patients"),summary.optInt("therapists"),summary.optInt("admins"),
                summary.optInt("active_links"),summary.optInt("unlinked_patients"),summary.optInt("exercises"),summary.optInt("active_exercises"),
                summary.optInt("sessions_week"),summary.optInt("pending_requests"),summary.optInt("schedulers")),
            activity.events,activity.next,backend,colleagueLinks)
    }
    override suspend fun clearPhoto(user:String) {authorized {t,_ -> call("/rest/v1/rpc/admin_clear_photo",JSONObject().put("p_user",user),t)}}
    override suspend fun loadActivity(before:Long)=authorized {token,_ -> auditPage(JSONArray(call("/rest/v1/rpc/admin_activity",JSONObject().put("p_before",before),token)))}
    private fun auditPage(rows:JSONArray):AuditPage {
        val events=(0 until minOf(rows.length(),ACTIVITY_PAGE)).map {val e=rows.getJSONObject(it)
            AuditEvent(e.getLong("id"),e.getString("action"),e.getString("target_type"),e.getString("target_id"),e.getString("recorded_at"),
                e.text("actor_id"),e.text("actor_name").orEmpty(),e.text("target_name").orEmpty(),e.text("related_name").orEmpty(),e.text("actor_photo"))}
        return AuditPage(events,if(rows.length()>ACTIVITY_PAGE) events.last().id else null)
    }
    override suspend fun setAccount(user:String,active:Boolean) {authorized {t,_ -> call("/rest/v1/rpc/admin_set_account",JSONObject().put("p_user",user).put("p_active",active),t)}}
    override suspend fun setRole(user:String,role:String,granted:Boolean) {authorized {t,_ -> call("/rest/v1/rpc/admin_set_role",JSONObject().put("p_user",user).put("p_role",role).put("p_granted",granted),t)}}
    override suspend fun setColleagues(first:String,second:String,active:Boolean) {authorized {t,_ -> call("/rest/v1/rpc/admin_set_colleagues",JSONObject().put("p_first",first).put("p_second",second).put("p_active",active),t)}}
    override suspend fun loadColleagues()=authorized {t,_ -> ColleagueJson.colleagues(JSONArray(call("/rest/v1/rpc/my_colleagues",JSONObject(),t)))}
    override suspend fun inviteColleague(email:String)=authorized {t,_ -> ColleagueJson.colleague(JSONObject(call("/rest/v1/rpc/invite_colleague",JSONObject().put("p_email",email.trim()),t)))}
    override suspend fun respondColleague(id:String,accept:Boolean)=authorized {t,_ -> ColleagueJson.colleague(JSONObject(call("/rest/v1/rpc/respond_colleague",JSONObject().put("p_link",id).put("p_accept",accept),t)))}
    override suspend fun endColleague(id:String) {authorized {t,_ -> call("/rest/v1/rpc/end_colleague",JSONObject().put("p_link",id),t)}}
    override suspend fun loadColleaguePatients()=authorized {t,_ -> ColleagueJson.patients(JSONArray(call("/rest/v1/rpc/colleague_patients",JSONObject(),t)))}
    override suspend fun openColleaguePatient(patientId:String)=authorized {t,_ -> ColleagueJson.opened(JSONObject(call("/rest/v1/rpc/open_colleague_patient",JSONObject().put("p_patient",patientId),t)))}
    override suspend fun loadColleaguePlan(patientId:String)=authorized {t,_ ->
        val id=java.net.URLEncoder.encode(patientId,"UTF-8")
        ColleagueJson.plan(JSONArray(call("/rest/v1/exercise_assignments?select=id,prescription_versions(version,side,minimum_degrees,maximum_degrees,target_repetitions,exercise:exercise_versions(definition))&active=eq.true&patient_id=eq.$id",null,t,"GET")))
    }
    override suspend fun loadColleagueAccess(patientId:String)=authorized {t,_ -> ColleagueJson.access(JSONObject(call("/rest/v1/rpc/patient_colleague_access",JSONObject().put("p_patient",patientId),t)))}
    /** #179: the account's own row only; the profile's update policy and the column grant hold the rest. */
    override suspend fun loadGuideFigure()=authorized {t,id ->
        JSONArray(call("/rest/v1/profiles?select=guide_figure&id=eq.$id",null,t,"GET")).optJSONObject(0)?.let {if(it.isNull("guide_figure")) null else GuideFigure.of(it.optString("guide_figure"))}
    }
    override suspend fun saveGuideFigure(figure:GuideFigure) {authorized {t,id -> call("/rest/v1/profiles?id=eq.$id",JSONObject().put("guide_figure",figure.wire),t,"PATCH")}}
    /** #177: the voice-over language, on the account's own row like the model. */
    override suspend fun loadVoiceLanguage()=authorized {t,id ->
        JSONArray(call("/rest/v1/profiles?select=voice_language&id=eq.$id",null,t,"GET")).optJSONObject(0)?.let {if(it.isNull("voice_language")) null else VoiceLanguage.of(it.optString("voice_language"))}
    }
    override suspend fun saveVoiceLanguage(language:VoiceLanguage) {authorized {t,id -> call("/rest/v1/profiles?id=eq.$id",JSONObject().put("voice_language",language.code),t,"PATCH")}}
    override suspend fun loadColleagueSharing()=authorized {t,_ -> JSONObject(call("/rest/v1/rpc/my_colleague_sharing",JSONObject(),t)).optBoolean("granted")}
    override suspend fun setColleagueSharing(granted:Boolean)=authorized {t,_ -> JSONObject(call("/rest/v1/rpc/set_colleague_sharing",JSONObject().put("p_granted",granted),t)).optBoolean("granted")}
    override suspend fun setLink(therapist:String,patient:String,active:Boolean) {authorized {t,_ -> call("/rest/v1/rpc/admin_set_link",JSONObject().put("p_therapist",therapist).put("p_patient",patient).put("p_active",active),t)}}
    override suspend fun setExercise(exercise:String,active:Boolean) {authorized {t,_ -> call("/rest/v1/rpc/admin_set_exercise",JSONObject().put("p_exercise",exercise).put("p_active",active),t)}}
    override suspend fun publishExercise(exercise:String,name:String,english:String,filipino:String) {authorized {t,_ -> call("/rest/v1/rpc/admin_publish_exercise",JSONObject().put("p_exercise",exercise).put("p_name",name).put("p_english",english).put("p_filipino",filipino),t)}}
    override suspend fun loadAvailability(from:String,to:String)=authorized {token,_ -> BookingJson.availability(JSONObject(call("/rest/v1/rpc/booking_availability",JSONObject().put("p_from",from).put("p_to",to),token)))}
    override suspend fun requestBooking(requestId:String,startsAt:String,reason:String)=authorized {token,_ ->
        val body=JSONObject().put("p_request",requestId).put("p_starts",startsAt).put("p_reason",reason.trim().ifEmpty {null} ?: JSONObject.NULL)
        BookingJson.booking(JSONObject(call("/rest/v1/rpc/request_booking",body,token)))
    }
    override suspend fun loadMyBookings()=authorized {token,_ -> BookingJson.bookings(JSONArray(call("/rest/v1/rpc/my_bookings",JSONObject(),token)))}
    override suspend fun cancelBooking(id:String) {authorized {token,_ -> call("/rest/v1/rpc/cancel_my_booking",JSONObject().put("p_booking",id),token)}}
    override suspend fun rescheduleBooking(id:String,startsAt:String) {authorized {token,_ -> call("/rest/v1/rpc/reschedule_my_booking",JSONObject().put("p_booking",id).put("p_starts",startsAt),token)}}
    override suspend fun markAttendance(id:String,attendance:String) {authorized {token,_ -> call("/rest/v1/rpc/mark_attendance",JSONObject().put("p_booking",id).put("p_attendance",attendance),token)}}
    override suspend fun loadWaitlist()=authorized {token,_ -> BookingJson.waitlist(JSONArray(call("/rest/v1/rpc/my_waitlist",JSONObject(),token)))}
    override suspend fun joinWaitlist(startsAt:String) {authorized {token,_ -> call("/rest/v1/rpc/join_waitlist",JSONObject().put("p_starts",startsAt),token)}}
    override suspend fun leaveWaitlist(startsAt:String) {authorized {token,_ -> call("/rest/v1/rpc/leave_waitlist",JSONObject().put("p_starts",startsAt),token)}}
    override suspend fun loadNotifications()=authorized {token,_ -> BookingJson.inbox(JSONObject(call("/rest/v1/rpc/my_notifications",JSONObject(),token)))}
    override suspend fun markNotificationsRead(ids:List<String>?)=authorized {token,_ ->
        call("/rest/v1/rpc/mark_notifications_read",JSONObject().put("p_ids",ids?.let {JSONArray(it)} ?: JSONObject.NULL),token).trim().toInt()}
    override suspend fun registerDevice(token:String) {authorized {bearer,_ -> call("/rest/v1/rpc/register_device",JSONObject().put("p_token",token).put("p_platform","android"),bearer)}}
    override suspend fun unregisterDevice(token:String) {authorized {bearer,_ -> call("/rest/v1/rpc/unregister_device",JSONObject().put("p_token",token),bearer)}}
    override suspend fun saveLanguage(language:String) {authorized {token,_ -> call("/rest/v1/rpc/set_my_language",JSONObject().put("p_language",language),token)}}
    override suspend fun loadNotificationSettings()=authorized {token,_ -> BookingJson.settings(JSONObject(call("/rest/v1/rpc/my_notification_settings",JSONObject(),token)))}
    override suspend fun saveNotificationSettings(settings:NotificationSettings)=authorized {token,_ ->
        BookingJson.settings(JSONObject(call("/rest/v1/rpc/save_notification_settings",BookingJson.settingsBody(settings),token)))}
    override suspend fun loadSchedule(from:String,to:String,therapist:Boolean)=authorized {token,_ ->
        BookingJson.schedule(JSONObject(call("/rest/v1/rpc/${if(therapist) "therapist_schedule" else "my_schedule"}",JSONObject().put("p_from",from).put("p_to",to),token)))}
    override suspend fun loadConversations()=authorized {token,_ -> ChatJson.conversations(call("/rest/v1/rpc/my_conversations",JSONObject(),token))}
    override suspend fun loadMessages(conversationId:String,before:ChatMessage?)=authorized {token,_ ->
        ChatJson.page(call("/rest/v1/rpc/conversation_messages",JSONObject().put("p_conversation",conversationId)
            .put("p_before_at",before?.createdAt ?: JSONObject.NULL).put("p_before_id",before?.id ?: JSONObject.NULL),token))
    }
    override suspend fun sendMessage(id:String,conversationId:String,body:String)=authorized {token,_ ->
        ChatJson.message(JSONObject(call("/rest/v1/rpc/send_message",JSONObject().put("p_id",id).put("p_conversation",conversationId).put("p_body",body),token)))
    }
    override suspend fun markConversationRead(conversationId:String) {authorized {token,_ -> call("/rest/v1/rpc/mark_conversation_read",JSONObject().put("p_conversation",conversationId),token)}}
    override suspend fun deleteMessage(id:String)=authorized {token,_ -> ChatJson.message(JSONObject(call("/rest/v1/rpc/delete_message",JSONObject().put("p_id",id),token)))}
    /** Asking the server who this is renews an expired token first, so the live connection never joins with one. */
    override suspend fun liveAccess()=authorized {token,_ -> call("/auth/v1/user",null,token,"GET"); LiveAccess(baseUrl,publicKey,token)}
    override suspend fun startAttachment(id:String,conversationId:String,draft:MediaDraft)=authorized {token,_ ->
        ChatJson.places(call("/rest/v1/rpc/start_attachment",JSONObject().put("p_id",id).put("p_conversation",conversationId).put("p_kind",draft.kind.key)
            .put("p_mime",draft.mime).put("p_width",draft.width).put("p_height",draft.height).put("p_duration_ms",draft.durationMs ?: JSONObject.NULL),token))
    }
    override suspend fun uploadMedia(path:String,bytes:ByteArray,mime:String) {authorized {token,_ -> storage("/storage/v1/object/$CHAT_BUCKET/$path",bytes.toRequestBody(mime.toMediaType()),token,upload=true)}}
    override suspend fun sendAttachment(id:String,caption:String)=authorized {token,_ ->
        val result=JSONObject(call("/rest/v1/rpc/send_attachment",JSONObject().put("p_id",id).put("p_caption",caption),token))
        // A file over its limit is refused and removed in the same step, so the answer says so rather than failing.
        result.optString("refused").takeIf {it.isNotBlank()}?.let {throw RemoteFailure(400,it)}
        ChatJson.message(result)
    }
    override suspend fun mediaLink(path:String,seconds:Int)=authorized {token,_ ->
        val signed=JSONObject(storage("/storage/v1/object/sign/$CHAT_BUCKET/$path",JSONObject().put("expiresIn",seconds).toString().toRequestBody("application/json".toMediaType()),token)).getString("signedURL")
        baseUrl.trimEnd('/')+"/storage/v1"+signed
    }
    override suspend fun loadSharedVideos(patientId:String)=authorized {token,_ ->
        SessionVideoJson.list(JSONArray(call("/rest/v1/session_videos?select=${SessionVideoJson.SELECT}&patient_id=eq.$patientId",null,token,"GET")))
    }
    override suspend fun startSessionVideo(id:String,sessionId:String,width:Int,height:Int,durationMs:Long)=authorized {token,_ ->
        ChatJson.places(call("/rest/v1/rpc/start_session_video",JSONObject().put("p_id",id).put("p_session",sessionId).put("p_width",width).put("p_height",height)
            .put("p_duration_ms",durationMs),token))
    }
    override suspend fun everSharedVideo(patientId:String)=authorized {token,_ ->
        call("/rest/v1/rpc/patient_ever_shared_video",JSONObject().put("p_patient",patientId),token).trim()=="true"
    }
    override suspend fun startSessionVideoAs(owner:String,id:String,sessionId:String,width:Int,height:Int,durationMs:Long)=authorized(owner) {token,_ ->
        ChatJson.places(call("/rest/v1/rpc/start_session_video",JSONObject().put("p_id",id).put("p_session",sessionId).put("p_width",width).put("p_height",height)
            .put("p_duration_ms",durationMs),token))
    }
    override suspend fun uploadSessionVideo(path:String,bytes:ByteArray,mime:String) {authorized {token,_ -> storage("/storage/v1/object/$VIDEO_BUCKET/$path",bytes.toRequestBody(mime.toMediaType()),token,upload=true)}}
    override suspend fun shareSessionVideo(id:String)=authorized {token,_ ->
        val result=JSONObject(call("/rest/v1/rpc/share_session_video",JSONObject().put("p_id",id),token))
        // A file over its limit is refused and removed in the same step, so the answer says so rather than failing.
        result.optString("refused").takeIf {it.isNotBlank()}?.let {throw RemoteFailure(400,it)}
        SessionVideoJson.video(result)
    }
    override suspend fun stopSharingVideo(id:String) {authorized {token,_ -> call("/rest/v1/rpc/stop_sharing_session_video",JSONObject().put("p_id",id),token)}}
    override suspend fun sessionVideoLink(path:String,seconds:Int)=authorized {token,_ ->
        val signed=JSONObject(storage("/storage/v1/object/sign/$VIDEO_BUCKET/$path",JSONObject().put("expiresIn",seconds).toString().toRequestBody("application/json".toMediaType()),token)).getString("signedURL")
        baseUrl.trimEnd('/')+"/storage/v1"+signed
    }
    // #178: the therapist's own demonstration videos, in their own private bucket.
    override suspend fun loadDemoVideos()=authorized {token,_ ->
        DemoVideoJson.list(JSONArray(call("/rest/v1/exercise_demo_videos?select=${DemoVideoJson.SELECT}",null,token,"GET")))
    }
    override suspend fun startDemoVideo(id:String,exerciseId:String,width:Int,height:Int,durationMs:Long)=authorized {token,_ ->
        ChatJson.places(call("/rest/v1/rpc/start_demo_video",JSONObject().put("p_id",id).put("p_exercise",exerciseId).put("p_width",width).put("p_height",height)
            .put("p_duration_ms",durationMs),token))
    }
    /** Streamed from the file, so a 50 MB video is never held in memory whole. */
    override suspend fun uploadDemoFile(path:String,file:String,mime:String) {
        authorized {token,_ -> storage("/storage/v1/object/$DEMO_BUCKET/$path",java.io.File(file).asRequestBody(mime.toMediaType()),token,upload=true)}
    }
    override suspend fun publishDemoVideo(id:String)=authorized {token,_ ->
        val result=JSONObject(call("/rest/v1/rpc/publish_demo_video",JSONObject().put("p_id",id),token))
        result.optString("refused").takeIf {it.isNotBlank()}?.let {throw RemoteFailure(400,it)}
        DemoVideoJson.video(result)
    }
    /** #180: the patient's prescriptions that have a video from their own therapist, with their choice. */
    override suspend fun loadMyExerciseDemos()=authorized {token,_ ->
        val rows=JSONArray(call("/rest/v1/rpc/my_exercise_demos",JSONObject(),token))
        (0 until rows.length()).map {val j=rows.getJSONObject(it)
            ExerciseDemo(j.getString("prescription_version_id"),j.getString("exercise_id"),DemoVideoJson.video(j.getJSONObject("video")),
                if(j.isNull("choice")) null else DemoChoice.of(j.getString("choice")))}
    }
    override suspend fun setDemoChoice(exerciseId:String,choice:DemoChoice) {authorized {token,_ -> call("/rest/v1/rpc/set_demo_choice",JSONObject().put("p_exercise",exerciseId).put("p_source",choice.wire),token)}}
    override suspend fun removeDemoVideo(exerciseId:String) {authorized {token,_ -> call("/rest/v1/rpc/remove_demo_video",JSONObject().put("p_exercise",exerciseId),token)}}
    override suspend fun demoVideoLink(path:String,seconds:Int)=authorized {token,_ ->
        val signed=JSONObject(storage("/storage/v1/object/sign/$DEMO_BUCKET/$path",JSONObject().put("expiresIn",seconds).toString().toRequestBody("application/json".toMediaType()),token)).getString("signedURL")
        baseUrl.trimEnd('/')+"/storage/v1"+signed
    }
    /** Storage takes raw files, so it has its own call. Paths come from the server and are checked before they are used. */
    private suspend fun storage(path:String,body:RequestBody,bearer:String,upload:Boolean=false,cacheControl:String?=null):String = withContext(Dispatchers.IO) {
        requireSafeBase()
        check(STORAGE_PATH.matches(path.substringBefore('?'))) {"Unexpected storage path"}
        val request=Request.Builder().url(baseUrl.trimEnd('/')+path).header("apikey",publicKey).header("Authorization","Bearer $bearer")
            .apply {if(upload) header("x-upsert","false");cacheControl?.let {header("cache-control",it)}}.post(body).build()
        http.newCall(request).execute().use {response ->
            val text=response.body?.string().orEmpty()
            // A file stored by an earlier try cannot be replaced, and need not be.
            if(upload && !response.isSuccessful && text.contains("Duplicate",ignoreCase=true)) return@use text
            if(!response.isSuccessful) throw RemoteFailure(response.code,null)
            text
        }
    }
    override suspend fun setConversationMuted(conversationId:String,muted:Boolean) {authorized {token,_ -> call("/rest/v1/rpc/set_conversation_muted",JSONObject().put("p_conversation",conversationId).put("p_muted",muted),token)}}
    override suspend fun shareProgress(id:String,conversationId:String,card:ChatCard.Progress,caption:String)=authorized {token,_ ->
        ChatJson.message(JSONObject(call("/rest/v1/rpc/share_progress",JSONObject().put("p_id",id).put("p_conversation",conversationId)
            .put("p_progress",ChatJson.progressFacts(card)).put("p_caption",caption),token)))
    }
    override suspend fun shareExercise(id:String,conversationId:String,assignmentId:String,caption:String)=authorized {token,_ ->
        ChatJson.message(JSONObject(call("/rest/v1/rpc/share_exercise",JSONObject().put("p_id",id).put("p_conversation",conversationId)
            .put("p_assignment",assignmentId).put("p_caption",caption),token)))
    }
    override suspend fun loadScheduled(conversationId:String)=authorized {token,_ -> ChatJson.scheduled(call("/rest/v1/rpc/my_scheduled_messages",JSONObject().put("p_conversation",conversationId),token))}
    override suspend fun scheduleMessage(id:String,conversationId:String,body:String,sendAt:String) {authorized {token,_ ->
        call("/rest/v1/rpc/schedule_message",JSONObject().put("p_id",id).put("p_conversation",conversationId).put("p_body",body).put("p_send_at",sendAt),token)}}
    override suspend fun cancelScheduled(id:String) {authorized {token,_ -> call("/rest/v1/rpc/cancel_scheduled_message",JSONObject().put("p_id",id),token)}}
    override suspend fun loadChatConsent()=authorized {token,_ -> ChatJson.consent(call("/rest/v1/rpc/my_chat_consent",JSONObject(),token))}
    override suspend fun setChatConsent(granted:Boolean)=authorized {token,_ -> ChatJson.consent(call("/rest/v1/rpc/set_chat_consent",JSONObject().put("p_granted",granted),token))}
    override suspend fun loadHistory(query:HistoryQuery,cursor:HistoryCursor?)=authorized { token,_ ->
        HistoryJson.decode(call(HistoryJson.path(query,cursor),null,token,"GET"))
    }
    override suspend fun loadSessionActivity(patientId:String,since:Instant)=authorized { token,_ ->
        HistoryJson.decodeActivity(call(HistoryJson.activityPath(patientId,since),null,token,"GET"))
    }
    override suspend fun invitePatient(email:String)=authorized { token,_ -> JSONObject(call("/rest/v1/rpc/invite_patient",JSONObject().put("p_email",email.trim()),token)).getString("code") }
    override suspend fun acceptInvitation(code:String) {authorized {token,_ -> call("/rest/v1/rpc/accept_patient_invitation",JSONObject().put("p_code",code.trim()),token)} }
    override suspend fun revokeLink(patientId:String) {authorized {token,_ -> call("/rest/v1/rpc/revoke_patient_link",JSONObject().put("p_patient",patientId),token)} }
    override suspend fun publishPrescription(draft:PrescriptionDraft) {authorized {token,_ ->
        val p=JSONObject().put("minimum_cycle_ms",draft.minimumCycleMs).put("maximum_cycle_ms",draft.maximumCycleMs).put("peak_hold_ms",draft.peakHoldMs).put("max_trunk_lean_degrees",draft.maxTrunkLean).put("confidence",draft.confidence).apply {draft.focusJoint?.let {put("focus_joint",it.name)}; draft.sideSeconds?.let {put("side_seconds",it)}}
        val body=JSONObject().put("p_assignment",draft.assignmentId).put("p_version",draft.requestId).put("p_patient",draft.patientId).put("p_exercise",draft.exerciseId).put("p_side",if(draft.bilateral) "bilateral" else draft.side.name.lowercase()).put("p_low",draft.low).put("p_high",draft.high).put("p_repetitions",draft.repetitions).put("p_parameters",p)
        if(draft.scheduleId!=null) call("/rest/v1/rpc/publish_scheduled_prescription",body.put("p_schedule",draft.scheduleId),token)
        else call("/rest/v1/rpc/publish_prescription",body,token)
    }}
    override suspend fun loadExerciseDay(patientId:String)=authorized {token,_ -> ScheduleJson.day(JSONObject(call("/rest/v1/rpc/exercise_day",JSONObject().put("p_patient",patientId),token)))}
    override suspend fun saveSchedule(draft:ScheduleDraft)=authorized {token,_ -> ScheduleJson.schedule(JSONObject(call("/rest/v1/rpc/save_exercise_schedule",ScheduleJson.save(draft),token)))}
    override suspend fun endSchedule(scheduleId:String) {authorized {token,_ -> call("/rest/v1/rpc/end_exercise_schedule",JSONObject().put("p_schedule",scheduleId),token)}}
    override suspend fun stopExercise(assignmentId:String) {authorized {token,_ -> call("/rest/v1/rpc/stop_exercise",JSONObject().put("p_assignment",assignmentId),token)}}
    override suspend fun createCustomExercise(draft:CustomExerciseDraft)=authorized {token,_ ->
        val body=JSONObject().put("p_id",draft.id).put("p_name",draft.name.trim()).put("p_joint",draft.joint.name).put("p_english",draft.english.trim())
            .put("p_filipino",draft.filipino.trim().ifBlank {null} ?: JSONObject.NULL)
        call("/rest/v1/rpc/create_custom_exercise",body,token).trim().trim('"')
    }
    override suspend fun archiveCustomExercise(exerciseId:String) {authorized {token,_ -> call("/rest/v1/rpc/archive_custom_exercise",JSONObject().put("p_exercise",exerciseId),token)} }
    override suspend fun requestPatientData(id:String,kind:String) {authorized {token,_ -> call("/rest/v1/rpc/request_patient_data",JSONObject().put("p_id",id).put("p_kind",kind),token)} }
    override suspend fun uploadConsent(owner:String,id:String,event:String,version:String,occurredAt:Long) {authorized(owner) {token,_ ->
        call("/rest/v1/rpc/record_consent",JSONObject().put("p_id",id).put("p_event",event).put("p_version",version).put("p_occurred_at",Instant.ofEpochMilli(occurredAt).toString()),token)
    }}
    override suspend fun uploadSession(owner:String,payload:String) {authorized(owner) {token,_ ->
        val result=JSONObject(call("/rest/v1/rpc/ingest_session",JSONObject().put("p_payload",JSONObject(payload)),token))
        check(result.getString("sessionId")==JSONObject(payload).getString("sessionId"))
    }}
}

private const val ADMIN_PAGE=50
private const val ACTIVITY_PAGE=30
/** JSON null and missing keys both read as null; org.json's optString would return the text "null". */
private fun JSONObject.text(key:String):String?=if(isNull(key)) null else getString(key)

private const val CHAT_BUCKET="chat-media"
private const val VIDEO_BUCKET="session-videos"
private const val DEMO_BUCKET="exercise-demo-videos"
/**
 * conversation/attachment/media.ext or preview.jpg under the chat bucket, or patient/video/media.mp4 or preview.jpg under the session
 * video bucket (#129), for upload or for a link; or a profile photo upload.
 */
private val STORAGE_PATH=Regex("/storage/v1/object/((sign/)?chat-media/[0-9a-f-]{36}/[0-9a-f-]{36}/(media\\.(jpg|webp|mp4|webm)|preview\\.jpg)|(sign/)?(session-videos|exercise-demo-videos)/[0-9a-f-]{36}/[0-9a-f-]{36}/(media\\.mp4|preview\\.jpg)|avatars/[0-9a-f-]{36}/[0-9a-f]{32}\\.webp)")
private const val AVATAR_BUCKET="avatars"
private const val PHOTO_MIME="image/webp"
/** Every photo gets a new name, so a stored file never changes and can be cached for a year. */
private const val PHOTO_CACHE="max-age=31536000"
private val PHOTO_PATH=Regex("[0-9a-f-]{36}/[0-9a-f]{32}\\.(webp|jpg)")
