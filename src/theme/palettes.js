/**
 * 059 Phone colours: the White and Dark looks, defined in one place (FR-013).
 *
 * Every screen reads its colours from a palette by ROLE name, never by hex, so a screen does not
 * know which look it is on and a third look (a colour theme) can be added by adding one more
 * column here.
 *
 * Rules (constraints.md, data-model.md):
 *   - WHITE values are today's code, copied from release/1.0 (see
 *     `__tests__/whiteBaseline.json`), written in the baseline's normalised spelling (lower-case
 *     hex, `white` -> `#ffffff`, `gray` -> `#808080`). White must not change by one pixel (FR-002).
 *   - There is at least one role per distinct White value, and two different White shades are
 *     never merged into one role. A White value used for clearly different purposes is split
 *     (`#ffffff` is `surface`, `card`, `onPrimary`, `onMedia`, ...) because their Dark values differ.
 *     Several roles may share one Dark value.
 *   - DARK values come from the Timeline's dark blue family: page #0a1424, text #e8eef7, panels
 *     #16263f, #1b2638, #142a40, #0f1d33, #0f1c30, #111a29, #1b2430, #11151c. Text is light,
 *     borders subtle, accents kept or lightened to stay readable on dark.
 *   - Roles named `timeline*` hold the Timeline's own colours: it is dark blue on White today, so
 *     its White value is today's and its Dark value is the same, so it looks identical on both.
 *     T020: that Dark blue family IS the app-wide Dark (page = `background`, text = `text`, panels =
 *     `surface`/`card`, lines = `line`), so the Timeline and the rest of the app show one dark blue.
 *   - Colours over photographs, video, the camera and map tiles (`onMedia*`, `media*`, `camera*`,
 *     `pin*`, black scrims) are not recoloured (FR-011): Dark equals White.
 *   - Translucent black overlays (modal backdrops) stay dark translucent on both looks.
 *
 * Each comment gives the role's White source value and where today's code uses it
 * (`property:count in files`). Move tasks (T012-T020) may add roles; a role added for one file
 * must never change another file's White colours.
 */

// [white, dark] per role. Order: most-used first.
const TABLE = {
  // White #ffffff — page and panel backgrounds (backgroundColor)
  surface: ['#ffffff', '#16263f'],
  // White #ffffff — cards and list rows on a grey page (backgroundColor)
  card: ['#ffffff', '#1b2638'],
  // White #ffffff — text and icons on blue, red and green buttons (color)
  onPrimary: ['#ffffff', '#ffffff'],
  // White #ffffff — text and icons over photos, video and the camera (FR-011: kept)
  onMedia: ['#ffffff', '#ffffff'],
  // White #ffffff — white rings and borders separating avatars and chips from a surface (borderColor)
  surfaceEdge: ['#ffffff', '#16263f'],
  // White #ffffff — Switch thumbColor
  switchThumb: ['#ffffff', '#ffffff'],
  // White #ffffff — brightest text on the Timeline's dark blue
  timelineTextBright: ['#ffffff', '#ffffff'],
  // White #8e8e93 — color:156 iconColor:7 placeholderTextColor:3 in StarButton, capture/DualShutterCamera, capture/PieceList, capture/SaveAudienceSheet, capture/VoiceRecorderBar, common/ConnectionStatusIndicator +48
  textMuted: ['#8e8e93', '#8aa0bc'],
  // White #4361ee — primary buttons and fills (backgroundColor, PRIMARY_COLOR)
  primary: ['#4361ee', '#4361ee'],
  // White #4361ee — primary blue used as text, links and icons
  primaryText: ['#4361ee', '#8da2f7'],
  // White #000000 — black text (color)
  textStrong: ['#000000', '#e8eef7'],
  // White #000000 — shadowColor
  shadow: ['#000000', '#000000'],
  // White #000000 — black behind full-screen photos, video and the camera (FR-011: kept)
  mediaBackdrop: ['#000000', '#000000'],
  // White #1c1c1e — color:78 backgroundColor:2 in capture/PieceList, capture/SaveAudienceSheet, capture/VoiceRecorderBar, common/SyncStatusBadge, family/PersonSheet, home/StoryCard +32
  textLabel: ['#1c1c1e', '#e8eef7'],
  // White #007aff — iOS-blue fills and borders
  accent: ['#007aff', '#0a84ff'],
  // White #007aff — iOS-blue text, icons and links
  accentText: ['#007aff', '#4ea1ff'],
  // White #333333 — color:52 TEXT_COLOR:13 INK:1 in journal/CalendarListHeading, journal/CalendarPickerModal, journal/CalendarPickerModal.web, journal/EngagementSection, journal/EntryGalleryModal, journal/EntryGalleryModal.web +33
  text: ['#333333', '#e8eef7'],
  // White #666666 — color:45 TEXT_MUTED:11 in auth/ForgotPasswordModal, journal/CalendarPickerModal.web, journal/EngagementSection, journal/JournalDateBar, journal/QuickCaptureBar, journal/ReactionPicker +23
  textSecondary: ['#666666', '#aab8cc'],
  // White #ff3b30 — color:42 backgroundColor:5 iconColor:3 in capture/PieceList, capture/SaveAudienceSheet, common/ConnectionStatusIndicator, common/NotificationBadge, common/SyncStatusBadge, journal/JournalComposeModal +20
  danger: ['#ff3b30', '#ff453a'],
  // White #8aa0bc — color:38 MUTED:9 TIMELINE_MUTED:1 in timeline/DismissedPlaceholder, timeline/Gateway, timeline/HighlightList, timeline/JumpToYear, timeline/LifeEventRow, timeline/MemoryPanel +17
  timelineMuted: ['#8aa0bc', '#8aa0bc'],
  // White #f2f2f7 — grouped page background; backgroundColor:47 in auth/AccountDeletionDone, capture/PieceList, capture/SaveAudienceSheet, family/PersonSheet, family/ViewingBar, home/HomeChips +26
  background: ['#f2f2f7', '#0a1424'],
  // White #e5e5ea — borderColor:16 borderBottomColor:14 backgroundColor:7 in capture/CaptureDock, capture/SaveAudienceSheet, family/PersonSheet, journal/JournalComposeModal, journal/MediaGalleryTab, map/JournalMapView.web +18
  line: ['#e5e5ea', '#2a3b57'],
  // White #64748b — color:21 TEXT_MUTED:14 friend:2 in events/EventCard, events/EventsList, events/TemplateCard, home/HomeEventLine, people/PeopleList, people/PeoplePicker +21
  textSlateMuted: ['#64748b', '#8aa0bc'],
  // White #999999 — color:20 placeholderTextColor:9 PLACEHOLDER_COLOR:2 in journal/EngagementSection, journal/QuickCaptureBar, journal/VoicePlayer, map/LocationPicker.web, media/AudioPlayer, media/AudioRecorder +7
  textFaint: ['#999999', '#7a8ea8'],
  // White #e0e0e0 — backgroundColor:13 BORDER_COLOR:11 borderTopColor:2 in journal/CalendarCoils, journal/EngagementSection, journal/JournalEntryCard, journal/QuickCaptureBar, media/AudioPlayer, media/DerivativeImage +17
  lineGrey: ['#e0e0e0', '#2a3b57'],
  // White #1a1a2e — color:27 in people/PeopleList, people/PeoplePicker, people/PersonCorrections, profile/PlaceSearchField, requests/ChangeWordSheet, requests/MemoryAnsweredNote +9
  textInk: ['#1a1a2e', '#e8eef7'],
  // White rgba(0,0,0,0.5) — modal backdrops and scrims over media; backgroundColor:25 in capture/DualShutterCamera, journal/CalendarPickerModal.web, journal/EntryGalleryModal, journal/FullScreenMediaViewer, journal/JournalEntryCard, journal/MediaExplorerSheet +12
  overlay: ['rgba(0,0,0,0.5)', 'rgba(0,0,0,0.5)'],
  // White #dc2626 — color:18 DANGER:4 backgroundColor:2 in events/RsvpBar, people/PeopleList, people/PeoplePicker, people/PersonCorrections, places/MemoryRequestCard, requests/AddSomeoneSheet +15
  dangerStrong: ['#dc2626', '#f87171'],
  // White #f0f4ff — blue-white page background (BACKGROUND_COLOR); backgroundColor:14 BACKGROUND_COLOR:7 FEED_BACKGROUND:1 in journal/CalendarListHeading, journal/JournalEntryCard, journal/MediaExplorerSheet, journal/MediaExplorerSheet.web, map/JournalMapView, places/MemoryCard +11
  backgroundBlue: ['#f0f4ff', '#0a1424'],
  // White #f0f0f0 — backgroundColor:22 in journal/JournalEntryCard, journal/MediaExplorerSheet, journal/MediaExplorerSheet.web, journal/QuickCaptureBar, journal/ReactionPicker, media/VideoPosterTile +11
  fillSubtle: ['#f0f0f0', '#142a40'],
  // White #2b7de9 — tab bar active tint and capture accents; color:13 borderColor:3 backgroundColor:3 in capture/CaptureDock, capture/PieceList, capture/SaveAudienceSheet, capture/VoiceRecorderBar, people/FindPeopleSheet, suggestions/SendRequestSheet +4
  brand: ['#2b7de9', '#4a93f0'],
  // White #2b7de9 — the same blue as a button FILL under white text (backgroundColor in capture/CaptureScreen save button, LoginScreen submit); Dark is deeper so white text reads (4.88:1) where `brand` (text/icon on the dark page) is light
  brandFill: ['#2b7de9', '#2f6fd0'],
  // White #f2f2f7 — unselected chip fill (home/HomeChips); Dark is a panel so the chip has a visible shape on the Dark page
  chipFill: ['#f2f2f7', '#16263f'],
  // White #e8eef7 — color:13 TEXT:7 in timeline/Gateway, timeline/JumpToYear, timeline/LifeEventRow, timeline/MemoryPanel, timeline/MomentRow, timeline/PeopleRail +10
  timelineText: ['#e8eef7', '#e8eef7'],
  // White #1e293b — color:19 in events/DateTimeField, events/EventCard, events/EventsList, events/TemplateCard, home/HomeEventLine, EventDetailScreen +2
  textSlate: ['#1e293b', '#e8eef7'],
  // White #ff9500 — color:13 iconColor:3 WARNING_COLOR:1 in common/ConnectionStatusIndicator, common/SyncStatusBadge, journal/FloatingActionButton, journal/JournalEntryCard, map/LocationPicker.web, DeleteAccountScreen +5
  warning: ['#ff9500', '#ff9f0a'],
  // White #e2e8f0 — backgroundColor:7 borderColor:5 borderBottomColor:4 in events/DateTimeField, events/RsvpBar, people/PeopleList, people/PeoplePicker, people/PersonCorrections, profile/PlaceSearchField +10
  lineSlate: ['#e2e8f0', '#2a3b57'],
  // White #e5e5e5 — borderBottomColor:8 backgroundColor:4 borderTopColor:2 in journal/CalendarPickerModal, journal/CalendarPickerModal.web, journal/DateSwipeContainer, journal/EntryGalleryModal, journal/EntryGalleryModal.web, journal/MediaExplorerSheet +3
  lineLight: ['#e5e5e5', '#2a3b57'],
  // White #3c3c43 — color:16 in auth/AccountDeletionDone, family/ViewingBar, home/HomeChips, requests/AddSomeoneSheet, suggestions/SendRequestSheet, suggestions/SuggestionsView +5
  textLabelSecondary: ['#3c3c43', '#c7d3e3'],
  // White #34c759 — color:12 SUCCESS_COLOR:1 SyncStatusIndicator:1 in auth/AccountDeletionDone, common/ConnectionStatusIndicator, common/SyncStatusBadge, journal/FloatingActionButton, journal/JournalEntryCard, media/AudioRecorder +7
  success: ['#34c759', '#30d158'],
  // White rgba(0,0,0,0.4) — backgroundColor:15 in capture/SaveAudienceSheet, events/DateTimeField, family/PersonSheet, journal/JournalComposeModal, journal/QuickCaptureBar, people/FindPeopleSheet +8
  overlayLight: ['rgba(0,0,0,0.4)', 'rgba(0,0,0,0.4)'],
  // White #c7c7cc — color:10 borderColor:3 backgroundColor:1 in journal/EntryGalleryModal, journal/EntryGalleryModal.web, journal/VoicePlayer, map/JournalMapView.web, map/MemoryRouteMap.web, media/AudioRecorder.web +7
  iconFaint: ['#c7c7cc', '#6b7f9c'],
  // White #d1d1d6 — backgroundColor:9 borderBottomColor:2 in capture/SaveAudienceSheet, family/PersonSheet, people/FindPeopleSheet, requests/AddSomeoneSheet, requests/BlockSheet, requests/ChangeWordSheet +5
  sheetHandle: ['#d1d1d6', '#3a4a62'],
  // White #cbd5e1 — color:5 borderColor:5 backgroundColor:1 in events/EventCard, events/EventsList, events/GuestAvatarRow, home/HomeEventLine, people/PeopleList, places/PlaceDetailsExplorer +5
  lineSlateStrong: ['#cbd5e1', '#3a4a62'],
  // White #f5f5f7 — backgroundColor:11 in journal/JournalComposeModal, map/JournalMapView.web, map/LocationPicker.web, media/AudioPlayer.web, media/AudioRecorder.web, media/MediaPicker.web +5
  fillWeb: ['#f5f5f7', '#142a40'],
  // White #475569 — color:9 in events/DateTimeField, events/GuestAvatarRow, events/RsvpBar, EventDetailScreen, EventFormScreen
  textSlateSecondary: ['#475569', '#c7d3e3'],
  // White transparent — borderColor:8 backgroundColor:1 in events/TemplateCard, journal/CalendarSheetBody, journal/FacesRow, journal/FullScreenMediaViewer, places/PlaceDetailsExplorer, timeline/PeopleRail +3
  transparent: ['transparent', 'transparent'],
  // White #636366 — color:9 in home/StoryCard, ImportScreen, StoryBacklogScreen, UndatedPhotosScreen
  textLabelTertiary: ['#636366', '#aab8cc'],
  // White rgba(0,0,0,0.3) — backgroundColor:9 in journal/EntryGalleryModal, journal/EntryGalleryModal.web, journal/FullScreenMediaViewer, journal/MediaExplorerSheet, journal/MediaExplorerSheet.web, media/CameraCapture +2
  overlayFaint: ['rgba(0,0,0,0.3)', 'rgba(0,0,0,0.3)'],
  // White #f1f5f9 — backgroundColor:4 borderColor:1 borderBottomColor:1 in events/DateTimeField, events/EventCard, places/MemoryDetailModal, places/PlaceDetailsExplorer, profile/PlaceSearchField, EventDetailScreen
  fillSlate: ['#f1f5f9', '#142a40'],
  // White #888888 — color:4 TEXT_MUTED:3 in auth/ForgotPasswordModal, FamilyScreen, FriendsScreen, PersonJournalScreen, PersonProfileScreen, ProfileScreen
  textGrey: ['#888888', '#8aa0bc'],
  // White #f5f5f5 — backgroundColor:7 in common/SyncStatusBadge, journal/VoicePlayer, media/AudioPlayer, media/VideoThumbnail, places/YearMemoriesModal, PlacesScreen
  fillGrey: ['#f5f5f5', '#142a40'],
  // White #f8f9fa — backgroundColor:7 in journal/EntryGalleryModal, journal/EntryGalleryModal.web, journal/MediaExplorerSheet, journal/MediaExplorerSheet.web, FamilyScreen, FriendsScreen +1
  fillLight: ['#f8f9fa', '#1b2638'],
  // White #f0f0f0 (same as fillSubtle) — a fill drawn ON a panel or card (input pill, selected reaction, avatar/photo placeholder); Dark #2a4163 is visibly lighter than surface #16263f (1.47:1), card #1b2638 and the page (1.79:1), where fillSubtle is ~1.03:1
  fillOnPanel: ['#f0f0f0', '#2a4163'],
  // White #f8f9fa (same as fillLight) — the body of a full-screen sheet whose header is a `surface` panel; Dark is the page value so the header reads as a panel on it
  fillLightPage: ['#f8f9fa', '#0a1424'],
  // White #f8f9fa (same as fillLight) — the same, for the light grey fill drawn on a panel; Dark as fillOnPanel
  fillLightOnPanel: ['#f8f9fa', '#2a4163'],
  // White #e8eeff — backgroundColor:7 in journal/JournalEntryCard, map/MemoryRouteMap, map/MemoryRouteMap.web, map/PlaceMapPreview, map/PlaceMapPreview.web, timeline/YearMap +1
  primaryTint: ['#e8eeff', '#1a2c55'],
  // White #9aa3ad — color:7 in FamilyScreen, FriendsScreen
  textCoolMuted: ['#9aa3ad', '#8aa0bc'],
  // White #e5484d — backgroundColor:2 color:2 VIDEO_SHUTTER_COLOR:1 in capture/DualShutterCamera, capture/PieceList, capture/VoiceRecorderBar, capture/CaptureScreen
  record: ['#e5484d', '#ff5a5f'],
  // White #e5484d — the same red as a button FILL under white text (backgroundColor in capture/VoiceRecorderBar stop button); Dark is deeper so white text reads (4.67:1)
  recordFill: ['#e5484d', '#d6383e'],
  // White #8a94a6 — color:6 in events/DateTimeField, events/GuestAvatarRow, events/RsvpBar, EventDetailScreen
  textEventMuted: ['#8a94a6', '#8aa0bc'],
  // White #94a3b8 — color:6 in events/EventsList, requests/BlockSheet, requests/ChangeWordSheet, requests/MemoryQuestionCard, requests/RemoveSheet, requests/RequestCard
  textSlateFaint: ['#94a3b8', '#7a8ea8'],
  // White #dddddd — borderColor:4 UNPLAYED_COLOUR:1 in auth/ForgotPasswordModal, media/WaveformStrip, MyPrivacyScreen, PrivacyQuestions/LivesInScreen, ProfileScreen
  lineInput: ['#dddddd', '#3a4a62'],
  // White rgba(0,0,0,0.35) — backgroundColor:4 backdrop:1 in capture/DualShutterCamera, journal/CalendarSheetBody, people/PeoplePicker, people/PersonCorrections, EventDetailScreen
  overlaySoft: ['rgba(0,0,0,0.35)', 'rgba(0,0,0,0.35)'],
  // White #9333ea — grandfather:2 grandmother:2 colour:1 in capture/PieceList, places/MemoryCard, places/MemoryDetailModal
  relationGrandparent: ['#9333ea', '#b77cf5'],
  // White rgba(0,0,0,0.7) — backgroundColor:5 in media/VideoPosterTile, media/VideoThumbnail, media/VideoThumbnail.web, places/MemoryCard, places/ThenNowComparison
  scrimStrong: ['rgba(0,0,0,0.7)', 'rgba(0,0,0,0.7)'],
  // White #e05656 — color:5 in timeline/DismissedPlaceholder, timeline/MomentRow, timeline/ShowAllList, timeline/TripRow, timeline/YearCaption
  timelineDanger: ['#e05656', '#e05656'],
  // White #222222 — color:4 in auth/ForgotPasswordModal, MyPrivacyScreen, PrivacyQuestions/LivesInScreen, PrivacyQuestions/PrivacyQuestionFrame
  textDeep: ['#222222', '#e8eef7'],
  // White rgba(0,0,0,0.6) — backgroundColor:4 in capture/DualShutterCamera, media/VideoThumbnail, places/MemoryCard, timeline/sameYear/SameYearMap
  scrim: ['rgba(0,0,0,0.6)', 'rgba(0,0,0,0.6)'],
  // White #3a3a3c — color:4 in common/SyncStatusBadge, people/FindPeopleSheet
  textCharcoal: ['#3a3a3c', '#c7d3e3'],
  // White #5ba0f2 — (Dark #3f7fd6: white text on it reads at 4:1, T012) PRIMARY_COLOR:4 in home/StoryCard, ImportScreen, StoryBacklogScreen, UndatedPhotosScreen
  storyPrimary: ['#5ba0f2', '#3f7fd6'],
  // White #8a8179 — color:4 in journal/FacesRow, FamilyScreen
  textPaperMuted: ['#8a8179', '#8aa0bc'],
  // White rgba(255,255,255,0.3) — backgroundColor:4 in journal/FullScreenMediaViewer, journal/MediaGalleryTab, media/CameraCapture, media/MediaPreview
  onMediaControl: ['rgba(255,255,255,0.3)', 'rgba(255,255,255,0.3)'],
  // White rgba(67,97,238,0.2) — backgroundColor:3 borderColor:1 in journal/MediaExplorerSheet, journal/MediaExplorerSheet.web, map/EntryMarker, places/MemoryDetailModal
  primaryWash: ['rgba(67,97,238,0.2)', 'rgba(67,97,238,0.2)'],
  // White #10b981 — SUCCESS_COLOR:2 color:2 in places/IWasHereIndicator, places/MemoryRequestCard, places/ShareMemorySheet, InterviewModeScreen
  successGreen: ['#10b981', '#34d399'],
  // White #059669 — father:2 mother:2 in places/MemoryCard, places/MemoryDetailModal
  relationParent: ['#059669', '#2fbf8f'],
  // White #0891b2 — uncle:2 aunt:2 in places/MemoryCard, places/MemoryDetailModal
  relationAuntUncle: ['#0891b2', '#22b8d8'],
  // White #2a3b57 — BORDER:3 LINE:1 in timeline/Gateway, timeline/PeopleRail, timeline/YearCard, timeline/sameYear/SameYearPhotos
  timelineLine: ['#2a3b57', '#2a3b57'],
  // White #16263f — backgroundColor:4 in timeline/JumpToYear, timeline/PeopleRail, TimelineScreen
  timelinePanel: ['#16263f', '#16263f'],
  // White #1b2638 — backgroundColor:2 SURFACE:2 in timeline/MomentRow, timeline/TripRow, timeline/YearCard, timeline/sameYear/SameYearPhotos
  timelineSurface: ['#1b2638', '#1b2638'],
  // White #4a5a72 — DISABLED:2 color:2 in timeline/PeopleRail, timeline/YearHeader, timeline/sameYear/SameYearHeader
  timelineDisabled: ['#4a5a72', '#4a5a72'],
  // White rgba(0,0,0,0.55) — backgroundColor:4 in timeline/YearCard, timeline/sameYear/SameYearPhotos
  timelineScrim: ['rgba(0,0,0,0.55)', 'rgba(0,0,0,0.55)'],
  // White #9aa5b6 — placeholderTextColor:3 color:1 in EventFormScreen
  placeholderEvent: ['#9aa5b6', '#7a8ea8'],
  // White #c0392b — color:4 in ImportScreen, PrivacyQuestions/LivesInScreen, PrivacyQuestions/PrivacyQuestionFrame, UndatedPhotosScreen
  dangerDeep: ['#c0392b', '#f06a5c'],
  // White #f8f8f8 — backgroundColor:4 in MyPrivacyScreen, PersonProfileScreen, ProfileScreen
  backgroundProfile: ['#f8f8f8', '#0a1424'],
  // White #444444 — color:3 in auth/ForgotPasswordModal, media/FailedTile, PrivacyQuestions/PrivacyQuestionFrame
  textDark: ['#444444', '#c7d3e3'],
  // White #b3261e — color:3 in auth/ForgotPasswordModal, home/StoryCard, StoryBacklogScreen
  dangerMaterial: ['#b3261e', '#ff6b61'],
  // White rgba(255,255,255,0.92) — light panels over the camera (FR-011: kept)
  mediaGlass: ['rgba(255,255,255,0.92)', 'rgba(255,255,255,0.92)'],
  // White rgba(255,255,255,0.92) — light label panels over a map (a control, so it follows the look)
  mapGlass: ['rgba(255,255,255,0.92)', 'rgba(22,38,63,0.92)'],
  // White #fdecec — backgroundColor:3 in capture/VoiceRecorderBar, FamilyScreen, capture/CaptureScreen
  dangerTint: ['#fdecec', '#3a1d24'],
  // White #16a34a — color:3 in events/EventCard, events/RsvpBar, src/data/eventsData
  successDeep: ['#16a34a', '#4ade80'],
  // White #aeaeb2 — color:3 in family/PersonSheet, map/EntryMarker, SettingsScreen
  iconMuted: ['#aeaeb2', '#7a8ea8'],
  // White #e8e8e8 — backgroundColor:1 borderTopColor:1 borderBottomColor:1 in journal/CalendarCoils, journal/EngagementSection
  lineSoft: ['#e8e8e8', '#2a3b57'],
  // White #ece7e0 — borderColor:2 borderBottomColor:1 in journal/FacesRow, FamilyScreen
  linePaper: ['#ece7e0', '#2a3b57'],
  // White #cccccc — borderColor:2 backgroundColor:1 in media/AudioRecorder, MyPrivacyScreen, PrivacyQuestions/LivesInScreen
  lineMid: ['#cccccc', '#3a4a62'],
  // White #eef2ff — backgroundColor:3 in people/PeopleList, FacePersonScreen, PlacesScreen; Dark lifted from #1a2c55 (1.11:1 on a panel, T016) to #22386e
  primaryTintSoft: ['#eef2ff', '#22386e'],
  // White rgba(67,97,238,0.18) — backgroundColor:3 in timeline/LifeEventRow, timeline/MomentRow, timeline/TripRow
  timelinePrimaryWash: ['rgba(67,97,238,0.18)', 'rgba(67,97,238,0.18)'],
  // White #9fb4e8 — color:3 in timeline/LifeEventRow, timeline/MomentRow, timeline/TripRow
  timelineLink: ['#9fb4e8', '#9fb4e8'],
  // White #4285f4 — color:3 in DeleteAccountScreen, LoginScreen
  googleBlue: ['#4285f4', '#4285f4'],
  // White #f97316 — backgroundColor:3 in FamilyScreen, FriendsScreen, PlacesScreen
  orange: ['#f97316', '#fb923c'],
  // White #4a453f — color:3 in FamilySummaryScreen
  textPaper: ['#4a453f', '#e8eef7'],
  // White rgba(255,255,255,0.65) — borderColor:2 in capture/DualShutterCamera
  cameraRing: ['rgba(255,255,255,0.65)', 'rgba(255,255,255,0.65)'],
  // White #f2f7ff — backgroundColor:2 in capture/SaveAudienceSheet, suggestions/SendRequestSheet
  selectedTint: ['#f2f7ff', '#22386e'],
  // White #d97706 — color:2 in events/RsvpBar, src/data/eventsData
  warningDeep: ['#d97706', '#fbbf24'],
  // White #fde8e6 — backgroundColor:2 in home/StoryCard, StoryBacklogScreen
  dangerTintSoft: ['#fde8e6', '#3a1d24'],
  // White #8b9097 — color:2 in journal/CalendarCoils
  calendarCoil: ['#8b9097', '#6b7f9c'],
  // White rgba(0,0,0,0.15) — backgroundColor:1 boxShadow:1 in journal/CalendarCoils, journal/CalendarPickerModal.web
  shadowSoft: ['rgba(0,0,0,0.15)', 'rgba(0,0,0,0.15)'],
  // White rgba(240,244,255,0.95) — backgroundColor:2 in journal/DateSwipeContainer
  dateBarGlass: ['rgba(240,244,255,0.95)', 'rgba(10,20,36,0.95)'],
  // White #f0f2f5 — backgroundColor:2 in journal/EngagementSection
  fillComment: ['#f0f2f5', '#142a40'],
  // White #e8ecef — backgroundColor:2 in journal/EntryGalleryModal, journal/EntryGalleryModal.web
  fillGallery: ['#e8ecef', '#142a40'],
  // White #6b635a — color:2 in journal/FacesRow
  textPaperSecondary: ['#6b635a', '#c7d3e3'],
  // White #ff2d55 — color:1 pinColor:1 in journal/FloatingActionButton, journal/MediaExplorerSheet
  pink: ['#ff2d55', '#ff375f'],
  // White #5856d6 — color:1 iconColor:1 in journal/FloatingActionButton, SettingsScreen
  indigo: ['#5856d6', '#5e5ce6'],
  // White rgba(255,255,255,0.5) — color:2 in journal/FullScreenMediaViewer
  onMediaMuted: ['rgba(255,255,255,0.5)', 'rgba(255,255,255,0.5)'],
  // White #c7682a — color:2 in journal/JournalEntryCard
  textAmber: ['#c7682a', '#e08a4c'],
  // White rgba(0,0,0,0.2) — boxShadow:1 backgroundColor:1 in journal/JournalEntryCard, journal/ReactionPicker
  shadowMid: ['rgba(0,0,0,0.2)', 'rgba(0,0,0,0.2)'],
  // White #dadada — backgroundColor:2 in journal/MediaExplorerSheet, journal/MediaExplorerSheet.web
  fillPlaceholder: ['#dadada', '#2a3b57'],
  // White #8e44ad — map pin, drawn on map tiles; audio:2 in map/NumberedPin, map/NumberedPin.web
  pinAudio: ['#8e44ad', '#8e44ad'],
  // White #2f9e6e — map pin, drawn on map tiles; photo:2 in map/NumberedPin, map/NumberedPin.web
  pinPhoto: ['#2f9e6e', '#2f9e6e'],
  // White #c27c0e — map pin, drawn on map tiles; video:2 in map/NumberedPin, map/NumberedPin.web
  pinVideo: ['#c27c0e', '#c27c0e'],
  // White rgba(255,59,48,0.3) — backgroundColor:1 borderColor:1 in media/CameraCapture, places/MemoryDetailModal
  dangerWash: ['rgba(255,59,48,0.3)', 'rgba(255,59,48,0.3)'],
  // White rgba(255,255,255,0.85) — backgroundColor:2 in media/FailedTile, media/VideoPosterTile
  mediaGlassSoft: ['rgba(255,255,255,0.85)', 'rgba(255,255,255,0.85)'],
  // White rgba(255,255,255,0.7) — color:2 in media/MediaPreview, media/VideoThumbnail
  onMediaFaint: ['rgba(255,255,255,0.7)', 'rgba(255,255,255,0.7)'],
  // White rgba(255,255,255,0.1) — backgroundColor:2 in media/MediaPreview
  onMediaWash: ['rgba(255,255,255,0.1)', 'rgba(255,255,255,0.1)'],
  // White #ea580c — cousin:2 in places/MemoryCard, places/MemoryDetailModal
  relationCousin: ['#ea580c', '#fb8b4c'],
  // White #3a527a — backgroundColor:2 in places/MemoryDetailModal, places/MemoryRequestCard
  placesSlate: ['#3a527a', '#3a527a'],
  // White #e8f0fe — backgroundColor:2 in places/placesTheme, PlacesScreen
  placesTint: ['#e8f0fe', '#22386e'],
  // White #ffffff (same as surface) — 079: the soft tray holding an open city's places on the Places
  // panel (places/PlaceCard PlaceTray). Final-review fix: once the lines are gone the tray is the only
  // grouping cue, so in both looks it sits between the panel and the selected card in lightness
  // (panel < tray <= card), as in the prototype. White: the lightest shape on the #f0f4ff panel
  // (1.10:1; the old #f2f7ff was 1.02:1, invisible), the white selected card marked by its soft
  // shadow. Dark #0f1d33 (the Timeline family, as timelineGateway): 1.09:1 off the page, the selected
  // card (surface) 1.11:1 brighter, the picture paper (fillPaperOnPanel) 1.64:1, writing 6.9:1+.
  placesTray: ['#ffffff', '#0f1d33'],
  // White #dbe4ff — backgroundColor:2 in requests/ChangeWordSheet, requests/RequestCard
  requestTint: ['#dbe4ff', '#36548f'],
  // White rgba(67,97,238,0.14) — backgroundColor:2 in timeline/MomentRow, timeline/TripRow
  timelinePrimaryWashSoft: ['rgba(67,97,238,0.14)', 'rgba(67,97,238,0.14)'],
  // White #11151c — backgroundColor:2 in timeline/YearMedia, timeline/sameYear/SameYearPhotos
  timelineMedia: ['#11151c', '#11151c'],
  // White #5b8fd0 — AREA_LINE:1 color:1 in timeline/sameYear/SameYearMap, timeline/sameYear/SameYearMap.web
  timelineArea: ['#5b8fd0', '#5b8fd0'],
  // White #142a40 — backgroundColor:2 in timeline/sameYear/SameYearMap, timeline/sameYear/SameYearMap.web
  timelineMapPanel: ['#142a40', '#142a40'],
  // White #334155 — color:2 in EventFormScreen, PeopleScreen
  textSlateStrong: ['#334155', '#c7d3e3'],
  // White #15803d — color:2 in FacePersonScreen, PeopleScreen
  successText: ['#15803d', '#4ade80'],
  // White #4a545e — color:2 in FamilyScreen, FriendsScreen
  textMutedDeep: ['#4a545e', '#c7d3e3'],
  // White #948e86 — color:2 in FamilySummaryScreen
  textPaperFaint: ['#948e86', '#8aa0bc'],
  // White #c7d6ea — backgroundColor:2 in ImportScreen, UndatedPhotosScreen
  photoPlaceholder: ['#c7d6ea', '#3a4a62'],
  // White #ef4444 — RECORDING_COLOR:1 color:1 in InterviewModeScreen
  recording: ['#ef4444', '#f87171'],
  // White #1877f2 — color:2 in LoginScreen
  facebookBlue: ['#1877f2', '#1877f2'],
  // White #e9edf3 — backgroundColor:2 in StoryBacklogScreen, UndatedPhotosScreen
  fillStory: ['#e9edf3', '#2a4163'],
  // White #8a2a2d — color:2 in capture/CaptureScreen
  dangerTextDeep: ['#8a2a2d', '#f2a0a3'],
  // White #ffb800 — color:1 in StarButton
  star: ['#ffb800', '#ffc53d'],
  // White rgba(20,20,20,0.55) — backgroundColor:1 in auth/ForgotPasswordModal
  overlayModal: ['rgba(20,20,20,0.55)', 'rgba(20,20,20,0.55)'],
  // White #b9c2e8 — backgroundColor:1 in auth/ForgotPasswordModal
  primaryDisabled: ['#b9c2e8', '#3a4a7a'],
  // White #fdecea — backgroundColor:1 in auth/ForgotPasswordModal
  dangerTintForm: ['#fdecea', '#3a1d24'],
  // White #777777 — color:1 in auth/ForgotPasswordModal
  textGreyMid: ['#777777', '#8aa0bc'],
  // White rgba(0,0,0,0.65) — backgroundColor:1 in capture/DualShutterCamera
  cameraScrim: ['rgba(0,0,0,0.65)', 'rgba(0,0,0,0.65)'],
  // White rgba(255,255,255,0.15) — backgroundColor:1 in capture/DualShutterCamera
  cameraWash: ['rgba(255,255,255,0.15)', 'rgba(255,255,255,0.15)'],
  // White #1f9d55 — colour:1 in capture/PieceList
  pieceSaved: ['#1f9d55', '#3ecf7f'],
  // White #efeff4 — borderBottomColor:1 in capture/PieceList
  lineHairline: ['#efeff4', '#2a3b57'],
  // White #e0e7ff — backgroundColor:1 in events/EventCard
  eventTint: ['#e0e7ff', '#22386e'],
  // White #c7d2fe — color:1 in events/EventsList
  eventFaintText: ['#c7d2fe', '#8aa0bc'],
  // White #fca5a5 — color:1 in events/EventsList
  eventDangerFaint: ['#fca5a5', '#fca5a5'],
  // White #eef2f7 — backgroundColor:1 in events/GuestAvatarRow
  avatarFill: ['#eef2f7', '#2a4163'],
  // White #d0d0d0 — borderColor:1 in journal/CalendarCoils
  calendarCoilLine: ['#d0d0d0', '#3a4a62'],
  // White #fafafa — backgroundColor:1 in journal/CalendarCoils
  calendarPage: ['#fafafa', '#1b2638'],
  // White rgba(0,0,0,0.08) — backgroundColor:1 in journal/CalendarCoils
  calendarShadow: ['rgba(0,0,0,0.08)', 'rgba(0,0,0,0.08)'],
  // White #dce4f7 — borderBottomColor:1 in journal/CalendarListHeading
  lineBlue: ['#dce4f7', '#2a3b57'],
  // White #f7ecd3 — paper:1 in journal/CalendarSheetBody
  calendarPaper: ['#f7ecd3', '#16263f'],
  // White #ecdcb5 — paperShade:1 in journal/CalendarSheetBody
  calendarPaperShade: ['#ecdcb5', '#0f1d33'],
  // White rgba(255,250,235,0.75) — tile:1 in journal/CalendarSheetBody
  calendarTile: ['rgba(255,250,235,0.75)', 'rgba(27,38,56,0.75)'],
  // White rgba(255,250,235,0.35) — tileEmpty:1 in journal/CalendarSheetBody
  calendarTileEmpty: ['rgba(255,250,235,0.35)', 'rgba(27,38,56,0.35)'],
  // White #d9c9a4 — rule:1 in journal/CalendarSheetBody
  calendarRule: ['#d9c9a4', '#2a3b57'],
  // White #3a2f26 — ink:1 in journal/CalendarSheetBody
  calendarInk: ['#3a2f26', '#e8eef7'],
  // White rgba(58,47,38,0.62) — inkSoft:1 in journal/CalendarSheetBody
  calendarInkSoft: ['rgba(58,47,38,0.62)', 'rgba(232,238,247,0.62)'],
  // White rgba(58,47,38,0.34) — faded:1 in journal/CalendarSheetBody
  calendarFaded: ['rgba(58,47,38,0.34)', 'rgba(232,238,247,0.45)'],
  // White #1f4ea6 — picked:1 in journal/CalendarSheetBody
  calendarPicked: ['#1f4ea6', '#4a7fe0'],
  // White #d4e2fa — pickedSoft:1 in journal/CalendarSheetBody
  calendarPickedSoft: ['#d4e2fa', '#213a6b'],
  // White #b48a3c — today:1 in journal/CalendarSheetBody
  calendarToday: ['#b48a3c', '#d8a657'],
  // White #cdbb92 — grab:1 in journal/CalendarSheetBody
  calendarGrab: ['#cdbb92', '#3a4a62'],
  // White #9e9e9e — placeholderTextColor:1 in journal/JournalComposeModal
  placeholderCompose: ['#9e9e9e', '#7a8ea8'],
  // White rgba(67,97,238,0.1) — backgroundColor:1 in journal/JournalEntryCard
  primaryWashFaint: ['rgba(67,97,238,0.1)', 'rgba(67,97,238,0.1)'],
  // White #555555 — color:1 in journal/JournalEntryCard
  textMidDark: ['#555555', '#c7d3e3'],
  // White #ffd700 — map pin, drawn on map tiles; pinColor:1 in journal/MediaExplorerSheet
  pinGold: ['#ffd700', '#ffd700'],
  // White rgba(0,0,0,0.25) — boxShadow:1 in journal/ReactionPicker
  shadowPicker: ['rgba(0,0,0,0.25)', 'rgba(0,0,0,0.25)'],
  // White rgba(255,255,255,0.95) — light panel over the map (a control, so it follows the look); backgroundColor:1 in map/JournalMapView
  mapGlassStrong: ['rgba(255,255,255,0.95)', 'rgba(22,38,63,0.95)'],
  // White #fff9e6 — backgroundColor:1 in map/LocationPicker.web
  noticeTint: ['#fff9e6', '#3a2f14'],
  // White #996600 — color:1 in map/LocationPicker.web
  noticeText: ['#996600', '#e0b04a'],
  // White #f9f9f9 — backgroundColor:1 in map/LocationPicker.web
  fillInput: ['#f9f9f9', '#142a40'],
  // White #0a66c2 — color:1 in media/FailedTile
  linkRetry: ['#0a66c2', '#4ea1ff'],
  // White #b00020 — color:1 in media/FailedTile
  errorText: ['#b00020', '#ff6b7a'],
  // White rgba(255,255,255,0.2) — backgroundColor:1 in media/MediaPreview.web
  onMediaWashMid: ['rgba(255,255,255,0.2)', 'rgba(255,255,255,0.2)'],
  // White #2c2c2e — backgroundColor:1 in media/VideoThumbnail.web
  videoFallback: ['#2c2c2e', '#2c2c2e'],
  // White #d93025 — color:1 in people/FindPeopleSheet
  dangerGoogle: ['#d93025', '#ff6b5e'],
  // White #d0dcff — borderColor:1 in places/MemoryCard
  memoryEdge: ['#d0dcff', '#3a4a62'],
  // White #e0eaff — backgroundColor:1 in places/MemoryCard
  memoryTint: ['#e0eaff', '#1a2c55'],
  // White rgba(255,59,48,0.08) — backgroundColor:1 in places/MemoryDetailModal
  dangerWashFaint: ['rgba(255,59,48,0.08)', 'rgba(255,69,58,0.15)'],
  // White rgba(67,97,238,0.06) — backgroundColor:1 in places/MemoryDetailModal
  primaryWashFaintest: ['rgba(67,97,238,0.06)', 'rgba(67,97,238,0.12)'],
  // White #e8edff — backgroundColor:1 in places/MemoryRequestCard
  requestTintSoft: ['#e8edff', '#1a2c55'],
  // White #a0aec0 — backgroundColor:1 in places/MemoryRequestCard
  fillDisabled: ['#a0aec0', '#3a4a62'],
  // White #1da1f2 — color:1 in places/ShareMemorySheet
  twitterBlue: ['#1da1f2', '#1da1f2'],
  // White #d1d5db — backgroundColor:1 in places/ShareMemorySheet
  fillNeutral: ['#d1d5db', '#3a4a62'],
  // White #fff7ed — backgroundColor:1 in places/YearMemoriesModal
  yearTint: ['#fff7ed', '#4a3418'],
  // White #fed7aa — borderColor:1 in places/YearMemoriesModal
  yearEdge: ['#fed7aa', '#7a4a1e'],
  // White #ecfdf5 — backgroundColor:1 in requests/ConfirmedNote
  successTint: ['#ecfdf5', '#123323'],
  // White #14532d — color:1 in requests/ConfirmedNote
  successTextDeep: ['#14532d', '#86efac'],
  // White #eef1fe — backgroundColor:1 in requests/InviteLinkSheet
  inviteTint: ['#eef1fe', '#22386e'],
  // White #6b7280 — color:1 in requests/RemoveSheet
  textGreyCool: ['#6b7280', '#8aa0bc'],
  // White #0f1d33 — backgroundColor:1 in timeline/Gateway
  timelineGateway: ['#0f1d33', '#0f1d33'],
  // White #0f1c30 — backgroundColor:1 in timeline/JumpToYear
  timelineSheet: ['#0f1c30', '#0f1c30'],
  // White #3a4a62 — backgroundColor:1 in timeline/JumpToYear
  timelineHandle: ['#3a4a62', '#3a4a62'],
  // White #111a29 — backgroundColor:1 in timeline/MemoryPanel
  timelineMemoryPanel: ['#111a29', '#111a29'],
  // White #f5c542 — color:1 in timeline/MomentRow
  timelineStar: ['#f5c542', '#f5c542'],
  // White rgba(138,160,188,0.18) — backgroundColor:1 in timeline/ShowAllList
  timelineMutedWash: ['rgba(138,160,188,0.18)', 'rgba(138,160,188,0.18)'],
  // White #c7d3e3 — color:1 in timeline/YearCaption
  timelineCaption: ['#c7d3e3', '#c7d3e3'],
  // White #2a3a52 — borderBottomColor:1 in timeline/YearCaption
  timelineCaptionLine: ['#2a3a52', '#2a3a52'],
  // White #1b2430 — backgroundColor:1 in timeline/YearMedia
  timelineMediaPanel: ['#1b2430', '#1b2430'],
  // White #d8a657 — HEADING:1 in timeline/sameYear/SameYearList
  timelineHeading: ['#d8a657', '#d8a657'],
  // White #0a1424 — BG:1 in TimelineScreen
  timelinePage: ['#0a1424', '#0a1424'],
  // White #b08968 — accent:1 in src/data/eventsData
  eventAccentWarm: ['#b08968', '#b08968'],
  // White #f3ece1 — accentSoft:1 in src/data/eventsData
  eventAccentWarmSoft: ['#f3ece1', '#2e261c'],
  // White #e0a500 — accent:1 in src/data/eventsData
  eventAccentGold: ['#e0a500', '#e0a500'],
  // White #fff3d6 — accentSoft:1 in src/data/eventsData
  eventAccentGoldSoft: ['#fff3d6', '#3a2f14'],
  // White #5b6cff — accent:1 in src/data/eventsData
  eventAccentBlue: ['#5b6cff', '#5b6cff'],
  // White #e8ecff — accentSoft:1 in src/data/eventsData
  eventAccentBlueSoft: ['#e8ecff', '#2a3f7d'],
  // White #5b6cff — the party accent drawn as an icon on its soft fill (accentInk in src/data/eventsData); Dark lightened so the icon reads on #2a3f7d
  eventAccentBlueInk: ['#5b6cff', '#9aa6ff'],
  // White #dcfce7 — soft:1 in src/data/eventsData
  eventSoftGreen: ['#dcfce7', '#123323'],
  // White #fef3c7 — soft:1 in src/data/eventsData
  eventSoftAmber: ['#fef3c7', '#3a2f14'],
  // White #fee2e2 — soft:1 in src/data/eventsData
  eventSoftRed: ['#fee2e2', '#3a1d24'],
  // White #e2e8f0 — soft fill behind the Invited RSVP pill (soft in src/data/eventsData); Dark a panel-visible slate
  eventSoftSlate: ['#e2e8f0', '#2a3b57'],
  // White #808080 — tab bar inactive tint ('gray' in today's code); tabBarInactiveTintColor:1 in src/navigation/AppNavigator
  tabInactive: ['#808080', '#8aa0bc'],
  // React Navigation's theme (059 T009). Today AppNavigator gives NavigationContainer no theme, so
  // the library draws its DefaultTheme; these White values are DefaultTheme's own strings,
  // recorded under `implicit` in the baseline. Tab bar and header background (card), the
  // screens' page behind content (background), borders, text, tint and badge.
  navPrimary: ['rgb(0, 122, 255)', '#0a84ff'],
  navBackground: ['rgb(242, 242, 242)', '#0a1424'],
  navCard: ['rgb(255, 255, 255)', '#16263f'],
  navText: ['rgb(28, 28, 30)', '#e8eef7'],
  navBorder: ['rgb(216, 216, 216)', '#2a3b57'],
  navNotification: ['rgb(255, 59, 48)', '#ff453a'],
  // White #ececf0 — backgroundColor:1 in DeleteAccountScreen
  fillDelete: ['#ececf0', '#142a40'],
  // White #fef2f2 — backgroundColor:1 in EventDetailScreen
  dangerTintEvent: ['#fef2f2', '#5a2229'],
  // White #fecaca — borderColor:1 in EventDetailScreen
  dangerEdge: ['#fecaca', '#7a2e33'],
  // White #eab0b0 — borderColor:1 in FamilyScreen
  dangerEdgeSoft: ['#eab0b0', '#6a2e33'],
  // White #3a352f — color:1 in FamilyScreen
  textPaperDeep: ['#3a352f', '#e8eef7'],
  // White #faf8f4 — backgroundColor:1 in FamilySummaryScreen
  backgroundPaper: ['#faf8f4', '#0a1424'],
  // White #e6e1d8 — borderBottomColor:1 in FamilySummaryScreen
  linePaperSoft: ['#e6e1d8', '#2a3b57'],
  // White #2563eb — LINK_COLOR:1 in FriendsScreen
  link: ['#2563eb', '#60a5fa'],
  // White #8a939d — color:1 in FriendsScreen
  textFriendMuted: ['#8a939d', '#8aa0bc'],
  // White #e53935 — color:1 in LoginScreen
  dangerLogin: ['#e53935', '#ff6b61'],
  // White #d0d0d5 — borderColor:1 in MyPrivacyScreen
  lineInputSoft: ['#d0d0d5', '#3a4a62'],
  // White #eeeeee — borderBottomColor:1 in PersonJournalScreen
  lineFaint: ['#eeeeee', '#2a3b57'],
  // White #ece7df — backgroundColor:1 in PlacesScreen
  fillPaper: ['#ece7df', '#142a40'],
  // White #e6f0fd — backgroundColor:1 in PrivacyQuestions/LivesInScreen
  selectedTintSoft: ['#e6f0fd', '#1a2c55'],
  // White #ff950020 — backgroundColor:1 in ProfileScreen
  warningWash: ['#ff950020', '#ff9f0a33'],
  // White #e8f2ff — backgroundColor:1 in ProfileScreen
  accentTint: ['#e8f2ff', '#1a2c55'],
  // White #ffe5e5 — backgroundColor:1 in ProfileScreen
  dangerTintProfile: ['#ffe5e5', '#3a1d24'],
  // White #e5e7eb — backgroundColor:1 in RequestsScreen
  fillTab: ['#e5e7eb', '#142a40'],
  // White #5ac8fa — iconColor:1 in SettingsScreen
  teal: ['#5ac8fa', '#64d2ff'],
  // White #f2f6ff — backgroundColor:1 in StoryBacklogScreen
  storyTint: ['#f2f6ff', '#0a1424'],
  // White #a0a0a5 — placeholderTextColor:1 in UndatedPhotosScreen
  placeholderUndated: ['#a0a0a5', '#7a8ea8'],
  // White #2d6a4f — color:1 in UndatedPhotosScreen
  successForest: ['#2d6a4f', '#4ade80'],
  // White #e3e9f2 — borderColor:1 in UndatedPhotosScreen
  lineUndated: ['#e3e9f2', '#2a3b57'],
  // White #d5dbe5 — borderColor:1 in UndatedPhotosScreen
  lineUndatedStrong: ['#d5dbe5', '#3a4a62'],
  // White #1f7a45 — color:1 in capture/CaptureScreen
  captureSuccessText: ['#1f7a45', '#4ade80'],
  // White #8a6d00 — color:1 in capture/CaptureScreen
  captureWarningText: ['#8a6d00', '#e0b04a'],
  // White #fff7e0 — backgroundColor:1 in capture/CaptureScreen
  captureWarningTint: ['#fff7e0', '#3a2f14'],
  // White #e8f6ee — backgroundColor:1 in capture/CaptureScreen
  captureSuccessTint: ['#e8f6ee', '#123323'],
  // White #c7c7cc — input and field borders (borderColor); iconFaint is the icon role
  lineInputIos: ['#c7c7cc', '#3a4a62'],
  // White #cbd5e1 — faint chevron icon on a slate row (Ionicon color); readable on Dark
  iconSlateFaint: ['#cbd5e1', '#6b7f9c'],
  // White #e5484d — record button and shutter over the camera (FR-011: kept, Dark equals White)
  cameraRecord: ['#e5484d', '#e5484d'],
  // White #1c1c1e — a dark filled pill (backgroundColor); its text is onInk. Dark is the light text colour so the pill stays high-contrast
  fillInk: ['#1c1c1e', '#e8eef7'],
  // White #ffffff — text on a fillInk pill (color); Dark is dark so it reads on the light pill
  onInk: ['#ffffff', '#0a1424'],
  // White #9333ea — the Video label on a piece row in capture (color); relationGrandparent is for family relations
  pieceVideo: ['#9333ea', '#b77cf5'],
  // White #ef4444 — a record or stop button FILL under white content (backgroundColor, InterviewModeScreen); `recording` is for the dot and time text
  recordingFill: ['#ef4444', '#dc2626'],
  // White #ff9500 — the orange action fill under a white icon (journal FAB menu); same on Dark, a saturated fill like the camera's
  warningFill: ['#ff9500', '#ff9500'],
  // White #34c759 — the green action fill under a white icon (journal FAB menu); same on Dark
  successFill: ['#34c759', '#34c759'],
  // White #f5f5f5 — a grey fill drawn ON a panel or card (Places search field, photo placeholders, YearMemoriesModal); Dark is lifted so it shows against the panel
  fillGreyOnPanel: ['#f5f5f5', '#2a4163'],
  // White #10b981 — the green badge FILL under white content (IWasHereIndicator); `successGreen` is for text and icons
  successGreenFill: ['#10b981', '#0b8a5f'],
  // White #64748b — a slate FILL under white content (IWasHereIndicator count badge, ShareMemorySheet share option); `textSlateMuted` is for text
  slateFill: ['#64748b', '#51647f'],
  // White #f5f5f7 (same as fillWeb) — the page behind the people screens (backgroundColor in PeopleScreen, FacePersonScreen); Dark is the page value, where fillWeb is a panel
  pageSoft: ['#f5f5f7', '#0a1424'],
  // White #f97316 (same as orange) — the orange round button FILL under a white icon (FamilyScreen, FriendsScreen "Places" button); Dark is deeper so the white icon reads (5.2:1), where `orange` is light
  orangeFill: ['#f97316', '#c2410c'],
  // White #f1f5f9 (same as fillSlate) — the hairline between rows of the place search results (borderBottomColor in profile/PlaceSearchField); Dark is a subtle line, where fillSlate is a panel fill
  lineSlateFaint: ['#f1f5f9', '#2a3b57'],
  // White #5856d6 (same as indigo) — an indigo ICON on its own 12% wash (iconColor in SettingsScreen); Dark is lighter so the icon reads on the wash (3.6:1), where `indigo` is a fill
  indigoIcon: ['#5856d6', '#8f8dff'],
  // White #8e8e93 — a map pin of unknown kind, drawn on the map tile (NumberedPin); same on both looks
  pinUnknown: ['#8e8e93', '#8e8e93'],
  // White #f1f5f9 — the track of a segmented toggle drawn ON a panel (PlaceDetailsExplorer); Dark is lifted so the active segment (a surface) shows against it
  fillSlateOnPanel: ['#f1f5f9', '#2a4163'],
  // White #f9f9f9 — a text field's fill drawn ON a panel (LocationPicker.web); Dark is lifted so the field shows against the panel
  fillInputOnPanel: ['#f9f9f9', '#2a4163'],
  // White #e2e8f0 — the track of the Events screen's My / Invites / Drafts toggle (backgroundColor in EventsScreen); Dark is a panel so the active segment (segmentActive) shows against it
  trackSlate: ['#e2e8f0', '#16263f'],
  // White #ffffff — the active segment of a segmented toggle on a track (EventsScreen, RequestsScreen); Dark is lifted so it shows against the track
  segmentActive: ['#ffffff', '#2a4163'],
  // White #e2e8f0 — a disabled button FILL on a card or sheet (backgroundColor in the request sheets and cards); its label is textSlateFaint. `fillDisabled` is #a0aec0
  fillDisabledSlate: ['#e2e8f0', '#2a3b57'],
  // White #dc2626 — the red confirm button FILL under white text (backgroundColor in requests/BlockSheet, RemoveSheet); `dangerStrong` is for text and icons and is too light under white text on Dark
  dangerStrongFill: ['#dc2626', '#c52a2a'],
  // White #f2f2f7 (same as background) — a grey button or list FILL drawn ON a card or sheet (backgroundColor in requests/RequestCard, MemoryQuestionCard, ChangeWordSheet, RequestsScreen); Dark is lifted so it shows against the panel
  fillGroupedOnPanel: ['#f2f2f7', '#2a4163'],
  // White #f1f5f9 — the soft white subtitle drawn over an event's cover photo (color in EventDetailScreen); kept on both looks (FR-011)
  onMediaSoft: ['#f1f5f9', '#f1f5f9'],
  // White #ff3b30 (same as danger) — the red FILL under white content (NotificationBadge, offline banner, camera record badge, recorder stop); Dark is deeper so white text reads, where `danger` is for text and icons
  dangerFill: ['#ff3b30', '#d92d24'],
  // White #ff9500 (same as warning) — the orange banner or button FILL under white text (ConnectionStatusIndicator connecting, SyncStatusBadge pending); Dark is deeper so white text reads (4.2:1), where `warningFill` stays saturated for a white icon
  amberFill: ['#ff9500', '#b36b00'],
  // White #8e8e93 (same as textMuted) — the grey banner FILL under white content (ConnectionStatusIndicator "Disconnecting"); Dark is deeper so white text reads, where `textMuted` is light
  mutedFill: ['#8e8e93', '#5f7391'],
  // White #1c1c1e — the dark panel behind the icon on the "camera not available" page (CameraCapture.web), drawn on the black camera backdrop; kept on both looks (FR-011)
  mediaPanel: ['#1c1c1e', '#1c1c1e'],
  // White #000000 — black text on the white glass labels over the camera (CameraCapture); kept on both looks (FR-011), where `textStrong` turns light on Dark
  onMediaGlass: ['#000000', '#000000'],
  // White #666666 — a disabled arrow on the black photo/video viewer (MediaPreview.web); kept on both looks (FR-011)
  mediaDisabled: ['#666666', '#666666'],
  // White #e0e0e0 — a placeholder plate or track drawn ON a panel or card (failed or missing media tile, video poster, audio progress track); Dark is lifted so it shows against the panel
  fillPlateOnPanel: ['#e0e0e0', '#2a4163'],
  // White #ece7df (same as fillPaper) — the paper behind a place card's picture, drawn ON the card (077); Dark is lifted as fillOnPanel, since fillPaper is 1.04:1 on the card
  fillPaperOnPanel: ['#ece7df', '#2a4163'],
  // White rgba(255,255,255,0.85) — the strip of actions at the foot of a failed or missing media tile (a control, so it follows the look); `mediaGlassSoft` stays white over photos
  plateGlass: ['rgba(255,255,255,0.85)', 'rgba(22,38,63,0.85)'],
  // Dark #7a8ea8 — the placeholder of a TextInput that set no placeholderTextColor. On Dark the platform's
  // translucent grey vanishes (1.09:1 on a sheet), so Dark draws this. White's value, rgba(60,60,67,0.3), is
  // iOS's own default and is never drawn: White leaves the platform default (`placeholderColour` returns
  // undefined), so Android keeps its own hint colour. Used through `placeholderColour({ look, palette })` in
  // ForgotPasswordModal, PeopleList, PlaceSearchField, AddSomeoneSheet, ChangeWordSheet, InviteLinkSheet,
  // RequestCard, SendRequestSheet, FacePersonScreen, MyPrivacyScreen, LivesInScreen
  placeholderSystem: ['rgba(60,60,67,0.3)', '#7a8ea8'],
};

function column(index) {
  const out = {};
  for (const [role, values] of Object.entries(TABLE)) out[role] = values[index];
  return Object.freeze(out);
}

/** Every role name, once. The same names exist in every palette. */
export const roles = Object.freeze(Object.keys(TABLE));

export const white = column(0);
export const dark = column(1);

/** The looks a person can choose, by the name stored in settings. */
export const palettes = Object.freeze({ white, dark });

/**
 * 059 T013/T014: the colour to draw TEXT or an ICON in when a screen was handed a fill colour as
 * `primaryColor`. The same value is a button fill under white content and a link on the page; on
 * White those are one blue, on Dark the fill stays deep and the link is lightened so it can be read.
 * A colour that is neither of the two brand fills is returned as it came.
 */
export function inkFor(palette, colour) {
  if (colour === palette.primary) return palette.primaryText;
  if (colour === palette.accent) return palette.accentText;
  return colour;
}

export default palettes;
