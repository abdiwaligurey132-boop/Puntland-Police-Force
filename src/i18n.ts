import type {ActionPermission, AppModule, Language} from './types.ts';

export const MODULE_LABELS: Record<AppModule, {so: string; en: string}> = {
  dashboard: {so: 'Bogga Xogta Guud', en: 'Dashboard'},
  criminals: {so: 'Diiwaanka Dambiilayaasha', en: 'Criminal Records'},
  cases: {so: 'Kiisaska & Baaritaanka', en: 'Cases & Investigations'},
  evidence: {so: 'Kaydka Caddaymaha', en: 'Evidence Custody'},
  officers: {so: 'Saraakiisha Booliska', en: 'Police Officers'},
  stations: {so: 'Saldhigyada Booliska', en: 'Police Stations'},
  communications: {so: 'Xiriirka Saldhigyada', en: 'Inter-Station Comms'},
  reports: {so: 'Warbixinnada Rasmiga ah', en: 'Official Reports'},
  audit_logs: {so: 'Diiwaanka Dhaqdhaqaaqa', en: 'Activity Logs'},
};

export const ACTION_LABELS: Record<ActionPermission, {so: string; en: string}> = {
  view: {so: 'Aragti (View)', en: 'View'},
  create: {so: 'Abuuris (Create)', en: 'Create'},
  edit: {so: 'Wax-ka-beddel (Edit)', en: 'Edit'},
  delete: {so: 'Tirtirid (Delete)', en: 'Delete'},
  approve: {so: 'Ansixin (Approve)', en: 'Approve Sharing'},
  export_pdf: {so: 'Soo Saarid PDF/Excel', en: 'Export PDF/Excel'},
  download: {so: 'Soo Dejin Faylal', en: 'Download Docs'},
  manage: {so: 'Maamul Gobol/Guud', en: 'Global/Cross-Station'},
};

export const ROLE_TITLE_OPTIONS = [
  'Regional Commander',
  'District Commander',
  'Police Officer',
  'Records Officer',
  'Case Officer',
];

export const PUNTLAND_REGIONS = [
  'Nugaal',
  'Bari',
  'Mudug',
  'Karkaar',
  'Sanaag',
  'Sool',
  'Cayn',
  'Gardafuu',
  'Haylaan',
];

export const UI_TEXT: Record<
  Language,
  {
    enterSystem: string;
    backHome: string;
    navPurpose: string;
    navCapabilities: string;
    navGallery: string;
    navContact: string;
    heroTagline: string;
    heroDescription: string;
    capabilitiesTitle: string;
    capabilitiesSubtitle: string;
    galleryTitle: string;
    gallerySubtitle: string;
    loginTitle: string;
    loginSubtitle: string;
    username: string;
    password: string;
    signInBtn: string;
    signingIn: string;
    forcePasswordTitle: string;
    forcePasswordDesc: string;
    forceSuperAdminTitle: string;
    forceSuperAdminDesc: string;
    newUsername: string;
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
    saveNewPassword: string;
    saveNewCredentials: string;
    logout: string;
    adminSettings: string;
    myProfile: string;
    globalSearch: string;
    notificationsCenter: string;
    superAdminRole: string;
    ordinaryUserRole: string;
    searchPlaceholder: string;
    addRecord: string;
    save: string;
    cancel: string;
    edit: string;
    delete: string;
    exportPdf: string;
    exportExcel: string;
    printDoc: string;
    noData: string;
    unauthorizedNotice: string;
    viewProfile: string;
    uploadPhoto: string;
    replacePhoto: string;
    viewLargePhoto: string;
  }
> = {
  so: {
    enterSystem: 'Gal Nidaamka',
    backHome: 'Ku Noqo Bogga Hore',
    navPurpose: 'Ujeeddada',
    navCapabilities: 'Awoodaha',
    navGallery: 'Sawirrada',
    navContact: 'Xiriirka',
    heroTagline: 'Dowladda Puntland · Taliska Guud ee Ciidanka Booliska',
    heroDescription:
      'Nidaamka Rasmiga ah ee Maamulka Dambiyada, Kiisaska, Caddaymaha, iyo Saldhigyada Ciidanka Booliska Dowladda Puntland. Waxaa loo dhisay inuu xoojiyo amniga, hufnaanta baaritaanka, iyo kaydinta xogta qarsoodiga ah ee hay’adaha amniga.',
    capabilitiesTitle: 'Tiirarka Shaqo ee Nidaamka PPCMS',
    capabilitiesSubtitle:
      'Isku-xirka saldhigyada booliska Puntland iyo xarunta dhexe ee baaritaanka dambiyada.',
    galleryTitle: 'Hawlaha iyo Muuqaalka Ciidanka Booliska Puntland',
    gallerySubtitle:
      'Sawirro rasmi ah oo laga maamulo qaybta Maamulaha Sare ee nidaamka.',
    loginTitle: 'Gelitaanka Rasmiga ah ee PPCMS',
    loginSubtitle:
      'Geli magaca isticmaalaha iyo ereyga sirta ah ee laguu qoondeeyay. Gelitaanka dadweynaha ma furna.',
    username: 'Magaca Isticmaalaha',
    password: 'Ereyga Sirta ah',
    signInBtn: 'Gal Nidaamka',
    signingIn: 'Waa la xaqiijinayaa...',
    forcePasswordTitle: 'Beddel Ereyga Sirta ah ee Ku Meel Gaarka ah',
    forcePasswordDesc:
      'Amniga nidaamka awgiis, waa inaad dejisaa erey sir ah oo cusub ka hor intaadan furin xogta rasmiga ah.',
    forceSuperAdminTitle: 'Deji Magaca & Ereyga Sirta Cusub ee Maamulaha',
    forceSuperAdminDesc:
      'Maadaama ay tahay markii ugu horreysay ee aad gasho, fadlan samee magac isticmaale oo cusub iyo erey sir ah oo joogto ah.',
    newUsername: 'Magaca Isticmaalaha Cusub',
    currentPassword: 'Ereyga Sirta ah ee Hadda',
    newPassword: 'Ereyga Sirta ah ee Cusub',
    confirmPassword: 'Xaqiiji Ereyga Sirta ah ee Cusub',
    saveNewPassword: 'Kaydi Ereyga Cusub',
    saveNewCredentials: 'Kaydi & Gal Nidaamka',
    logout: 'Ka Bax',
    adminSettings: 'Dejinta Maamulaha Sare',
    myProfile: 'Xogtayda & Sirta',
    globalSearch: 'Raadinta Guud',
    notificationsCenter: 'Ogeysiisyada',
    superAdminRole: 'Maamulaha Sare (Super Admin)',
    ordinaryUserRole: 'Sarkaal / Isticmaale',
    searchPlaceholder: 'Raadi magac, lambar, ama saldhig...',
    addRecord: 'Ku Dar Cusub',
    save: 'Kaydi',
    cancel: 'Jooji',
    edit: 'Wax Ka Beddel',
    delete: 'Tirtir',
    exportPdf: 'Soo Deji PDF',
    exportExcel: 'Soo Deji Excel',
    printDoc: 'Daabac',
    noData: 'Weli wax xog ah laguma darin qaybtan.',
    unauthorizedNotice: 'Ma lihid oggolaansho aad ku gasho qaybtan.',
    viewProfile: 'Eeg Xogta',
    uploadPhoto: 'Soo Geli Sawir',
    replacePhoto: 'Beddel Sawirka',
    viewLargePhoto: 'U Eeg Sawirka Si Weyn',
  },
  en: {
    enterSystem: 'Gal Nidaamka',
    backHome: 'Back to Homepage',
    navPurpose: 'Purpose',
    navCapabilities: 'Capabilities',
    navGallery: 'Gallery',
    navContact: 'Contact',
    heroTagline: 'Government of Puntland · General Police Headquarters',
    heroDescription:
      'Official Criminal, Case, Evidence, and Station Management Platform for the Puntland Police Force. Built to strengthen operational security, investigation integrity, and centralized law enforcement records.',
    capabilitiesTitle: 'Core Operational Pillars of PPCMS',
    capabilitiesSubtitle:
      'Unifying regional Puntland police stations with central criminal investigation oversight.',
    galleryTitle: 'Puntland Police Operations Gallery',
    gallerySubtitle:
      'Official imagery managed directly from the Super Admin settings console.',
    loginTitle: 'Official PPCMS Sign In',
    loginSubtitle:
      'Enter your assigned username and password. Public access to operational data is restricted.',
    username: 'Username',
    password: 'Password',
    signInBtn: 'Gal Nidaamka',
    signingIn: 'Authenticating...',
    forcePasswordTitle: 'Change Temporary Password',
    forcePasswordDesc:
      'For system security, you must set a new permanent password before accessing operational modules.',
    forceSuperAdminTitle: 'Create New Admin Username & Password',
    forceSuperAdminDesc:
      'Because this is your first login, you must create a new permanent username and password.',
    newUsername: 'New Username',
    currentPassword: 'Current Password',
    newPassword: 'New Password',
    confirmPassword: 'Confirm New Password',
    saveNewPassword: 'Save New Password',
    saveNewCredentials: 'Save & Go to Dashboard',
    logout: 'Sign Out',
    adminSettings: 'Super Admin Settings',
    myProfile: 'My Profile & Password',
    globalSearch: 'Global Search',
    notificationsCenter: 'Notifications',
    superAdminRole: 'Super Admin',
    ordinaryUserRole: 'Authorized User',
    searchPlaceholder: 'Search by name, code, or station...',
    addRecord: 'Add New',
    save: 'Save',
    cancel: 'Cancel',
    edit: 'Edit',
    delete: 'Delete',
    exportPdf: 'Export PDF',
    exportExcel: 'Export Excel',
    printDoc: 'Print',
    noData: 'No records found in this module.',
    unauthorizedNotice: 'You do not have permission to access this module.',
    viewProfile: 'View Profile',
    uploadPhoto: 'Upload Photograph',
    replacePhoto: 'Replace Photograph',
    viewLargePhoto: 'View Larger Photo',
  },
};
