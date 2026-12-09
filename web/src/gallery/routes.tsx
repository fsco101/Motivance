import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams, type RouteObject } from 'react-router'
import type { Slot } from '@/data/booking'
import type { Closure, Holiday, TimeOff } from '@/data/calendar'
import type { ScheduleAudience } from '@/data/schedule'
import { NO_FILTERS as NO_REQUEST_FILTERS, NO_SCHEDULE_FILTERS, type RequestRow } from '@/data/scheduler'
import { SignInPage } from '@/auth/SignInPage'
import { SignUpPage } from '@/auth/SignUpPage'
import type { Workspace } from '@/auth/roles'
import { toast } from '@/components/Toast'
import { AccountsView } from '@/features/admin/AccountsView'
import { ActivityView } from '@/features/admin/ActivityView'
import { AdminOverviewView } from '@/features/admin/AdminOverviewView'
import { CatalogueView } from '@/features/admin/CatalogueView'
import { LinksView } from '@/features/admin/LinksView'
import { BookSessionView } from '@/features/patient/BookSessionView'
import { MyBookingsView } from '@/features/patient/MyBookingsView'
import { RescheduleView } from '@/features/patient/RescheduleView'
import { ConnectPanel, PrivacyPanel } from '@/features/patient/PatientCareView'
import { PatientExercisesView } from '@/features/patient/PatientExercisesView'
import { PatientHomeView } from '@/features/patient/PatientHomeView'
import { UseThePhone } from '@/features/patient/UseThePhone'
import { ready, type Load } from '@/features/shared'
import { AssignmentEditorView } from '@/features/therapist/AssignmentEditorView'
import { GuideStage } from '@/features/exercise/guide/ExerciseGuide'
import { guideMotion } from '@/features/exercise/guide/rig'
import { ProfileView, type ProfileActions } from '@/features/profile/ProfileView'
import { ExercisesView } from '@/features/therapist/ExercisesView'
import { CameraCheckPage } from '@/features/exercise/CameraCheckPage'
import { SessionVideoPanel } from '@/features/exercise/video/SessionVideo'
import { PatientRecordView } from '@/features/therapist/PatientRecordView'
import { PatientsView } from '@/features/therapist/PatientsView'
import { NO_FILTERS, ProgressView } from '@/features/therapist/ProgressView'
import { ScheduleView } from '@/features/booking/ScheduleView'
import { ChatConsentPanel } from '@/features/chat/ChatAgreement'
import { MessagesIconLink, MessagesView } from '@/features/chat/MessagesView'
import { BellLink } from '@/features/notifications/NotificationBell'
import { NotificationsView } from '@/features/notifications/NotificationsView'
import { ClosureDialog, HolidayDialog, TimeOffDialog, type CalendarActions } from '@/features/scheduler/CalendarDialogs'
import { ConfirmedScheduleView } from '@/features/scheduler/ConfirmedScheduleView'
import { CalendarView, type CalendarTab } from '@/features/scheduler/CalendarView'
import { RequestDialog, type RequestActionKind, type RequestActions } from '@/features/scheduler/RequestDialogs'
import { RequestsView } from '@/features/scheduler/RequestsView'
import { SchedulerDashboardView } from '@/features/scheduler/SchedulerDashboardView'
import { WeeklySeriesDialog, type SeriesActions } from '@/features/scheduler/WeeklySeriesDialog'
import { TherapistHomeView } from '@/features/therapist/TherapistHomeView'
import { LandingPage } from '@/landing/LandingPage'
import '@/locales/booking'
import { Shell } from '@/layout/Shell'
import { AnimatedOutlet } from '@/motion/AnimatedOutlet'
import { ComponentGallery } from './ComponentGallery'
import * as data from './fixtures'

const THERAPIST = '/design/therapist'
const ADMIN = '/design/admin'
const PATIENT = '/design/patient'
const SCHEDULER = '/design/scheduler'

/** Any screen can be reviewed in any state: add ?state=loading, ?state=error or ?state=empty to its address. */
function useDemo<T>(value: T, empty: T): Load<T> {
  const [params] = useSearchParams()
  const state = params.get('state')
  if (state === 'loading') return { status: 'loading' }
  if (state === 'error') return { status: 'error', retry: () => toast.show('Retried') }
  return ready(state === 'empty' ? empty : value)
}

const said = (message: string) => () => toast.show(message)

function Frame({ workspace }: { workspace: Workspace }) {
  return (
    <Shell workspace={workspace} base={workspace === 'admin' ? ADMIN : workspace === 'patient' ? PATIENT : workspace === 'scheduler' ? SCHEDULER : THERAPIST} onSignOut={said('Signed out')} bell={workspace === 'admin' ? undefined : <>{(workspace === 'patient' || workspace === 'therapist') && <MessagesIconLink to={`/design/${workspace}/messages`} count={2} />}<BellLink to={`/design/${workspace}/notifications`} count={2} /></>} onSwitch={said('Switched workspace')}
      account={{ name: 'Dana Reyes', email: 'dana.reyes@example.test', workspaces: ['admin', 'therapist', 'patient'] }}>
      <AnimatedOutlet />
    </Shell>
  )
}

const Home = () => <TherapistHomeView base={THERAPIST} load={useDemo(data.therapistHome, { ...data.therapistHome, patients: 0, withoutPlan: 0, latest: [], recent: [] })} />
const many = data.patients.flatMap((patient, index) => Array.from({ length: 9 }, (_, copy) => ({ ...patient, id: `${patient.id}-${copy}`, name: `${patient.name} ${index * 9 + copy}` })))
const Patients = () => <PatientsView base={THERAPIST} load={useDemo(useSearchParams()[0].has('many') ? many : data.patients, [])} onInvite={async () => 'f3a9c1d27b6e4c0588a1d2e3f4a5b6c7d8e9f0a1b2c3d4e5'} onRevoke={said('Access revoked')} />
const Record = () => <PatientRecordView base={THERAPIST} load={useDemo(data.record, { ...data.record, schedules: [], everyDay: [], ended: [], missed: [], trend: null })}
  actions={{ onSaveSchedule: async () => toast.show('Schedule saved'), onEndSchedule: async () => toast.show('Schedule ended'), onRemovePlan: async () => toast.show('Exercise removed'), onSendExercise: said('Sent to chat') }} />
/** The built-in neck exercises' guide characters, side-on and facing (stroke presets 20 and 21), for review screenshots. */
const NeckGuides = () => (
  <div className="grid gap-6 p-6 tablet:grid-cols-2">
    <GuideStage motion={guideMotion('NECK', 'LEFT', 'Seated chin to chest', 15, 30, 'SIDE')} name="Seated chin to chest" className="h-80" />
    <GuideStage motion={guideMotion('NECK', 'LEFT', 'Seated neck side tilt', 35, 50, 'FRONT')} name="Seated neck side tilt" className="h-80" />
  </div>
)
/** Every joint's guide in both models, light and dark, for reviewing the 3D guide (#191) beside the flat drawing. */
const GUIDE_REVIEW = [
  guideMotion('SHOULDER', 'LEFT', 'Shoulder abduction', 15, 150, 'FRONT'), guideMotion('ELBOW', 'LEFT', 'Elbow flexion'), guideMotion('WRIST', 'RIGHT', 'Wrist extension'),
  guideMotion('HIP', 'LEFT', 'Standing hip flexion'), guideMotion('KNEE', 'LEFT', 'Seated knee extension'), guideMotion('ANKLE', 'RIGHT', 'Seated ankle pumps'),
  guideMotion('NECK', 'LEFT', 'Seated chin to chest', 15, 30, 'SIDE'), guideMotion('NECK', 'LEFT', 'Seated neck side tilt', 35, 50, 'FRONT'),
]
const Guides = () => {
  const dark = useSearchParams()[0].has('dark')
  return (
    <div className={`grid gap-4 p-4 tablet:grid-cols-4 ${dark ? 'bg-night' : ''}`}>
      {GUIDE_REVIEW.flatMap((motion, index) => (['male', 'female'] as const).map((figure) => (
        <GuideStage key={`${index}${figure}`} motion={motion} name={`${motion.joint} ${figure}`} figure={figure} dark={dark} className="h-56" />
      )))}
    </div>
  )
}
const Assign = () => <AssignmentEditorView load={useDemo({ patient: { id: 'p1', name: 'Ana Dela Cruz' }, catalogue: data.catalogue }, { patient: { id: 'p1', name: 'Ana Dela Cruz' }, catalogue: [] })} onPublish={said('Prescription published')} onCreateExercise={async () => 'v3'} />
function Progress() {
  const [filters, setFilters] = useState(NO_FILTERS)
  const base = { patients: [{ id: 'p1', name: 'Ana Dela Cruz' }], patientId: 'p1', exercises: [{ id: 'v1', name: 'Elbow flexion' }] }
  // Sample data stands in for the query, which applies these filters on the server.
  const sessions = data.sessions.filter((s) => (filters.exerciseVersionId === 'all' || s.prescription?.exerciseVersionId === filters.exerciseVersionId)
    && (filters.side === 'all' || s.prescription?.side === filters.side) && (!filters.from || s.startedAt.slice(0, 10) >= filters.from) && (!filters.through || s.startedAt.slice(0, 10) <= filters.through))
  return <ProgressView choices={useDemo(base, base)} results={useDemo({ sessions, more: true }, { sessions: [], more: false })} activity={data.exerciseActivity} filters={filters} onFilters={setFilters} onPatient={() => setFilters(NO_FILTERS)} onMore={said('Loaded older sessions')} onShare={said('Shared in chat')} />
}
function PatientHome() {
  const [open, setOpen] = useState(false)
  return <><PatientHomeView base={PATIENT} load={useDemo(data.patientHome, { ...data.patientHome, today: { ...data.restDay, state: 'none' }, recent: [] })} onStart={() => setOpen(true)} /><UseThePhone open={open} onOpenChange={setOpen} exercise={data.patientHome.today.todo[0]?.name} /></>
}
/** The finish screen's video (#175): the upload message, and Not now leaving the Upload button. Nothing is sent from here. */
function PatientSessionVideo() {
  const [video] = useState(() => { const blob = new Blob([], { type: 'video/mp4' }); return { blob, url: URL.createObjectURL(blob), width: 640, height: 480, durationMs: 30_000, sessions: ['gallery-session'], preview: null, at: Date.UTC(2026, 10, 25, 2) } })
  return <div className="max-w-[40rem]"><SessionVideoPanel video={video} owner="gallery" /></div>
}

function PatientExercises() {
  const navigate = useNavigate()
  return <PatientExercisesView base={PATIENT} load={useDemo(data.myToday, data.restDay)} onStart={said('Suggested the phone')} onCamera={() => void navigate(`${PATIENT}/camera-check`)} />
}
function PatientBook() {
  const [date, setDate] = useState<string | null>(data.availability.days[0]!.date)
  const [chosen, setChosen] = useState<Slot | null>(null)
  const [reason, setReason] = useState('')
  return <BookSessionView reason={reason} onReason={setReason} showReasonError={false} load={useDemo(data.availability, { ...data.availability, days: [] })} month={data.availability.days[0]!.date.slice(0, 7)} onMonth={said('Changed month')} canGoBack={false} canGoForward today={data.availability.days[0]!.date}
    date={date} onDate={setDate} chosen={chosen} onChoose={setChosen} onRequest={said('Requested')} onJoin={said('Joined the waitlist')} onLeave={said('Left the waitlist')} busy={false} />
}
function PatientMove() {
  const [date, setDate] = useState<string | null>(data.availability.days[0]!.date)
  const [chosen, setChosen] = useState<Slot | null>(null)
  return <RescheduleView booking={data.myBookings[0]!} load={useDemo(data.availability, { ...data.availability, days: [] })} month={data.availability.days[0]!.date.slice(0, 7)} onMonth={said('Changed month')} canGoBack={false} canGoForward today={data.availability.days[0]!.date}
    date={date} onDate={setDate} chosen={chosen} onChoose={setChosen} onMove={said('Moved')} busy={false} />
}
const PatientBookings = () => <MyBookingsView base={PATIENT} load={useDemo(data.myBookings, [])} waitlist={data.waitlist} onCancel={said('Cancelled')} onBook={async () => said('Requested')()} onLeave={said('Left the waitlist')} />
function PatientProgress() {
  const [filters, setFilters] = useState(NO_FILTERS)
  const base = { patients: [], patientId: 'p1', exercises: [{ id: 'v1', name: 'Elbow flexion' }] }
  return <ProgressView self choices={useDemo(base, base)} results={useDemo({ sessions: data.sessions, more: false }, { sessions: [], more: false })} activity={data.exerciseActivity} filters={filters} onFilters={setFilters} onPatient={() => undefined} onMore={said('Loaded more')} />
}
function PatientProfile() {
  return (
    <>
      <Profile />
      <div className="mt-5 grid items-start gap-5 desk:grid-cols-2">
        <ConnectPanel onConnect={async () => toast.show('Connected')} />
        <PrivacyPanel load={useDemo(data.privacy, { consent: null, requests: [] })} onWithdraw={async () => toast.show('Withdrawn')} onRequest={async () => toast.show('Requested')} />
        <ChatConsentPanel load={useDemo({ version: 'care-chat-v2', granted: true, media: true, accepted_version: 'care-chat-v2', at: '2026-11-05T02:00:00Z' }, { version: 'care-chat-v2', granted: false, media: false, accepted_version: null, at: null })} onChange={async () => toast.show('Changed')} />
      </div>
    </>
  )
}
/** A drawn stand-in for a stored file, since the gallery has no server to sign a link. */
const sampleLink = async (path: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='600' height='450'><rect width='600' height='450' fill='${path.includes('m9') ? '#0e7c86' : '#dcefec'}'/><circle cx='300' cy='200' r='90' fill='#6fe08f'/></svg>`)}`

/** ?live=off shows the dropped connection, ?preparing a video being made smaller, ?media a patient who has not allowed media, ?waiting a message on its way and one that failed, and ?agreement a patient who has not turned messages on. */
function Messages({ self }: { self?: boolean }) {
  const { id } = useParams()
  const [params] = useSearchParams()
  const base = self ? PATIENT : THERAPIST
  const list = self ? [{ ...data.conversations[0]!, side: 'patient' as const, otherId: 't1', otherName: 'Dana Reyes' }] : data.conversations
  const chosen = list.find((item) => item.id === id)
  const thread = useDemo({ messages: chosen?.id === 'c1' ? data.chatMessages : [], more: chosen?.id === 'c1', otherReadAt: '2026-11-05T02:30:00Z', open: chosen?.open ?? true, consented: chosen?.consented ?? true, media: chosen?.media ?? true }, { messages: [], more: false, otherReadAt: null, open: true, consented: true, media: true })
  const waiting = params.has('waiting') ? [{ id: 'w1', conversationId: 'c1', body: 'See you on Thursday.', createdAt: '2026-11-05T02:25:00Z', failed: false }, { id: 'w2', conversationId: 'c1', body: 'Bring the resistance band.', createdAt: '2026-11-05T02:26:00Z', failed: true }] : []
  return <MessagesView base={base} me="me" self={self} conversations={useDemo(list, [])} selected={id ?? null} thread={chosen ? thread : null} outgoing={waiting} connected={params.get('live') !== 'off'}
    actions={{ onSend: said('Sent'), onRetry: said('Trying again'), onDiscard: said('Discarded'), onOlder: said('Loaded older messages'), onDelete: said('Deleted'), onAttach: said('Attached'), onLink: sampleLink, onMute: said('Muted'), onSchedule: async () => toast.show('Scheduled'), onCancelScheduled: said('Removed') }}
    scheduled={self ? [] : [{ id: 's1', body: 'Your session is tomorrow at 9.', sendAt: '2026-11-06T00:00:00Z' }]}
    preparing={params.has('preparing') ? { kind: 'video', share: 0.4 } : null}
    agreement={self ? { granted: !params.has('agreement'), media: !params.has('media'), busy: false, onAccept: said('Messages turned on') } : undefined} />
}
const requestActions: RequestActions = {
  therapists: async () => data.therapistChoices, availability: async () => data.availability, confirm: async () => toast.show('Confirmed'), assign: async () => toast.show('Assigned'),
  reject: async () => toast.show('Rejected'), cancel: async () => toast.show('Cancelled'), reschedule: async () => toast.show('Rescheduled'), bulkReject: async () => toast.show('Rejected'), cancelSeries: async () => toast.show('Cancelled'),
}
const seriesActions: SeriesActions = {
  patients: async () => [{ id: 'p1', name: 'Ana Dela Cruz' }, { id: 'p2', name: 'Ramon Bautista' }], availability: async () => data.availability, preview: async () => data.seriesDates, create: async () => toast.show('Booked'),
}
const Notifications = () => <NotificationsView load={useDemo(data.inbox, { unread: 0, rows: [] })} onOpen={said('Opened')} onMarkAll={said('Marked read')} />

function Schedule({ audience }: { audience: ScheduleAudience }) {
  const [date, setDate] = useState<string | null>('2026-12-14')
  const load = useDemo(audience === 'patient' ? data.schedule : data.therapistSchedule, { days: [] })
  return <ScheduleView audience={audience} load={load} month="2026-12" onMonth={said('Changed month')} canGoBack canGoForward today="2026-12-01" date={date} onDate={setDate} recordPath={audience === 'therapist' ? (id) => `${THERAPIST}/patients/${id}` : undefined} />
}

const calendarActions: CalendarActions = {
  impact: async () => data.affected, availability: async () => data.availability, therapists: async () => data.therapistChoices, saveHoliday: async () => toast.show('Saved'), saveClosure: async () => toast.show('Saved'), saveTimeOff: async () => toast.show('Saved'),
}
function SchedulerSchedule() {
  const [params] = useSearchParams()
  const [filters, setFilters] = useState(NO_SCHEDULE_FILTERS)
  const [series, setSeries] = useState(params.has('series'))
  const rows = data.requests.filter((row) => row.status === 'confirmed' || row.status === 'rescheduled')
  return (
    <>
      <ConfirmedScheduleView load={useDemo({ rows, total: rows.length }, { rows: [], total: 0 })} therapists={data.therapistChoices} patients={[{ id: 'p1', name: 'Ana Dela Cruz' }]} filters={filters} onFilters={setFilters}
        sort={{ key: 'starts_at', direction: 'asc' }} onSort={said('Sorted')} page={0} onPage={said('Paged')} exporting={null} onExport={said('Exported')} onMark={said('Marked')} marking={false} onSeries={() => setSeries(true)} />
      {series && <WeeklySeriesDialog therapists={data.therapistChoices} actions={seriesActions} onClose={() => setSeries(false)} />}
    </>
  )
}

function SchedulerCalendar() {
  const [params] = useSearchParams()
  const [tab, setTab] = useState((params.get('tab') ?? 'hours') as CalendarTab)
  const [holiday, setHoliday] = useState<Holiday | null | undefined>()
  const [closure, setClosure] = useState<Closure | null | undefined>()
  const [timeOff, setTimeOff] = useState<TimeOff | null | undefined>()
  return (
    <>
      <CalendarView load={useDemo(data.calendar, data.calendar)} tab={tab} onTab={setTab} outsideHours={params.has('outside') ? 2 : 0} onSaveHours={async () => toast.show('Saved')} onSaveSettings={async () => toast.show('Saved')}
        onEditHoliday={setHoliday} onDeleteHoliday={said('Deleted')} onEditClosure={setClosure} onDeleteClosure={said('Deleted')} onEditTimeOff={setTimeOff} onDeleteTimeOff={said('Deleted')} />
      {holiday !== undefined && <HolidayDialog holiday={holiday} actions={calendarActions} onClose={() => setHoliday(undefined)} />}
      {closure !== undefined && <ClosureDialog closure={closure} actions={calendarActions} onClose={() => setClosure(undefined)} />}
      {timeOff !== undefined && <TimeOffDialog entry={timeOff} therapists={data.therapistChoices} actions={calendarActions} onClose={() => setTimeOff(undefined)} />}
    </>
  )
}

function SchedulerRequests() {
  const [selected, setSelected] = useState<RequestRow | null>(data.requests[0]!)
  const [checked, setChecked] = useState<readonly string[]>([])
  const [action, setAction] = useState<{ kind: RequestActionKind; row: RequestRow } | null>(null)
  const [filters, setFilters] = useState(NO_REQUEST_FILTERS)
  return (
    <>
      <RequestsView load={useDemo({ rows: data.requests, total: data.requests.length }, { rows: [], total: 0 })} therapists={data.therapistChoices} filters={filters} onFilters={setFilters} sort={{ key: 'created_at', direction: 'desc' }} onSort={said('Sorted')}
        page={0} onPage={said('Paged')} selected={selected} onSelect={setSelected} detail={ready(data.requestDetail)} checked={checked} onChecked={setChecked} onAct={(kind, row) => setAction({ kind, row })} onBulk={said('Bulk')} onOutdated={said('Outdated')} />
      {action && <RequestDialog kind={action.kind} row={action.row} actions={requestActions} onClose={() => setAction(null)} />}
    </>
  )
}
const Exercises = () => <ExercisesView load={useDemo(data.catalogue, data.catalogue.filter((item) => !item.custom))} onCreate={async () => toast.show('Exercise saved')} onRemove={said('Exercise removed')} />

const Overview = () => <AdminOverviewView base={ADMIN} backend={useDemo(data.backend, data.emptyBackend)} load={useDemo({ summary: data.summary, recent: data.activity.slice(0, 5) }, { summary: { ...data.summary, unlinkedPatients: 0, disabled: 0, pendingRequests: 0 }, recent: [] })} />
const Accounts = () => (
  <AccountsView self={data.accounts[1]!.id} load={useDemo({ accounts: data.accounts, hasMore: true }, { accounts: [], hasMore: false })}
    actions={{ onSearch: () => undefined, onMore: said('Loaded more'), onActive: said('Account status updated.'), onRole: said('Access updated.'), onClearPhoto: said('Profile photo removed.') }} />
)
const Links = () => <LinksView load={useDemo({ links: data.links, accounts: data.accounts }, { links: [], accounts: data.accounts })} onLink={said('Care-team link updated.')} />
const Catalogue = () => <CatalogueView load={useDemo(data.exercises, [])} actions={{ onActive: said('Exercise availability updated.'), onPublish: said('New exercise version published.') }} />
const Activity = () => <ActivityView load={useDemo({ events: data.activity, hasMore: true }, { events: [], hasMore: false })} onMore={said('Loaded older activity')} />

const profileActions: ProfileActions = {
  onSave: async () => toast.show('Profile updated.'), onPhoto: async () => toast.show('Profile photo updated.'), onRemovePhoto: async () => toast.show('Profile photo removed.'), onPassword: async () => toast.show('Password changed.'), onSetPassword: async () => toast.show('Password set.'),
}
const Profile = () => <ProfileView load={useDemo(data.profile, { ...data.profile, complete: false, consent: false, username: '', photo: null })} actions={profileActions} />

const SCREENS = [
  ['Landing', '/design/landing'], ['Sign-in', '/design/sign-in'], ['Sign-up', '/design/sign-up'], ['Components', '/design/components'],
  ['Therapist home', THERAPIST], ['Patients', `${THERAPIST}/patients`], ['Patient record', `${THERAPIST}/patients/p1`], ['Assignment editor', `${THERAPIST}/patients/p1/assign`], ['Exercises', `${THERAPIST}/exercises`], ['Progress', `${THERAPIST}/progress`], ['Messages', `${THERAPIST}/messages/c1`],
  ['Admin overview', ADMIN], ['Accounts', `${ADMIN}/accounts`], ['Links', `${ADMIN}/links`], ['Catalogue', `${ADMIN}/catalogue`], ['Activity', `${ADMIN}/activity`], ['Profile', `${ADMIN}/profile`],
] as const

function Index() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <h1 className="text-4xl font-bold">Motivance web design review</h1>
      <p className="mt-2 text-lg text-slate">Real components on sample data. Every screen also takes ?state=loading, ?state=error or ?state=empty.</p>
      <ul className="mt-6 divide-y divide-line">{SCREENS.map(([name, to]) => <li key={to}><Link to={to} className="block py-3 font-semibold hover:text-lagoon-deep">{name}</Link></li>)}</ul>
    </main>
  )
}

export const galleryRoutes: RouteObject[] = [{
  path: 'design',
  children: [
    { index: true, element: <Index /> },
    { path: 'components', element: <ComponentGallery /> },
    { path: 'neck-guides', element: <NeckGuides /> },
    { path: 'guides', element: <Guides /> },
    { path: 'sign-in', element: <SignInPage /> },
    { path: 'sign-up', element: <SignUpPage /> },
    { path: 'landing', element: <LandingPage /> },
    {
      path: 'therapist', element: <Frame workspace="therapist" />, handle: { crumb: 'nav.home' },
      children: [
        { index: true, element: <Home /> },
        { path: 'schedule', element: <Schedule audience="therapist" />, handle: { crumb: 'nav.schedule' } },
        { path: 'notifications', element: <Notifications />, handle: { crumb: 'nav.notifications' } },
        { path: 'patients', handle: { crumb: 'nav.patients' }, children: [
          { index: true, element: <Patients /> },
          { path: ':id', handle: { crumb: () => 'Ana Dela Cruz' }, children: [
            { index: true, element: <Record /> },
            { path: 'assign', element: <Assign />, handle: { crumb: 'assign.title' } },
          ] },
        ] },
        { path: 'exercises', element: <Exercises />, handle: { crumb: 'nav.exercises' } },
        { path: 'progress', element: <Progress />, handle: { crumb: 'nav.progress' } },
        { path: 'messages', handle: { crumb: 'nav.messages' }, children: [{ index: true, element: <Messages /> }, { path: ':id', element: <Messages /> }] },
        { path: 'profile', element: <Profile />, handle: { crumb: 'account.profile' } },
      ],
    },
    {
      path: 'patient', element: <Frame workspace="patient" />, handle: { crumb: 'nav.home' },
      children: [
        { index: true, element: <PatientHome /> },
        { path: 'schedule', element: <Schedule audience="patient" />, handle: { crumb: 'nav.schedule' } },
        { path: 'notifications', element: <Notifications />, handle: { crumb: 'nav.notifications' } },
        { path: 'book', element: <PatientBook />, handle: { crumb: 'nav.book' } },
        { path: 'bookings', element: <PatientBookings />, handle: { crumb: 'nav.bookings' } },
        { path: 'bookings/move', element: <PatientMove />, handle: { crumb: 'nav.moveSession' } },
        { path: 'exercises', element: <PatientExercises />, handle: { crumb: 'nav.exercises' } },
        { path: 'session-video', element: <PatientSessionVideo />, handle: { crumb: 'recording.title' } },
        { path: 'camera-check', element: <CameraCheckPage base={PATIENT} />, handle: { crumb: 'nav.cameraCheck' } },
        { path: 'progress', element: <PatientProgress />, handle: { crumb: 'nav.progress' } },
        { path: 'messages', handle: { crumb: 'nav.messages' }, children: [{ index: true, element: <Messages self /> }, { path: ':id', element: <Messages self /> }] },
        { path: 'profile', element: <PatientProfile />, handle: { crumb: 'account.profile' } },
      ],
    },
    {
      path: 'scheduler', element: <Frame workspace="scheduler" />, handle: { crumb: 'nav.home' },
      children: [{ index: true, element: <SchedulerDashboardView load={ready(data.schedulerSummary)} pending={ready({ rows: data.requests.filter((row) => row.status === 'pending'), total: 6 })} today={ready({ rows: data.requests.filter((row) => row.status === 'confirmed' || row.status === 'rescheduled'), total: 9 })} base={SCHEDULER} /> }, { path: 'requests', element: <SchedulerRequests />, handle: { crumb: 'nav.requests' } }, { path: 'schedule', element: <SchedulerSchedule />, handle: { crumb: 'nav.scheduleShort' } }, { path: 'calendar', element: <SchedulerCalendar />, handle: { crumb: 'nav.calendar' } }],
    },
    {
      path: 'admin', element: <Frame workspace="admin" />, handle: { crumb: 'nav.overview' },
      children: [
        { index: true, element: <Overview /> },
        { path: 'accounts', element: <Accounts />, handle: { crumb: 'nav.accounts' } },
        { path: 'links', element: <Links />, handle: { crumb: 'nav.links' } },
        { path: 'catalogue', element: <Catalogue />, handle: { crumb: 'nav.catalogue' } },
        { path: 'activity', element: <Activity />, handle: { crumb: 'nav.activity' } },
        { path: 'profile', element: <Profile />, handle: { crumb: 'account.profile' } },
      ],
    },
  ],
}]
