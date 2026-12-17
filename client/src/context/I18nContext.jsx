import React, { createContext, useContext, useState } from 'react';

const LANG_KEY = 'meal_alert_lang';

const DICT = {
  vi: {
    // App & Sidebar
    appTitle: 'Mealcount',
    appSubtitle: 'Suất ăn, Nhân sự & OT',
    loadingSystem: 'Đang tải hệ thống...',
    navDashboard1: 'Dashboard Mealcount',
    navDashboard2: 'Dự tính OT & Hiệu suất',
    navMeals: 'Thực tế D-1 (Suất & DT)',
    navStandards: 'Kế hoạch & Năm trước',
    navReports: 'Báo cáo Excel & Email',
    navAlerts: 'Cảnh báo Zalo / Kakao',
    navOrg: 'Cơ cấu Tổ chức (SM/AM)',
    navUsers: 'Tài khoản & Phân quyền',
    allBlocksScope: 'Toàn bộ khối điều hành',
    logout: 'Đăng xuất',
    collapseSidebar: 'Thu gọn thanh bên',
    expandSidebar: 'Mở rộng thanh bên',
    languageLabel: 'Ngôn ngữ',
    roleAdmin: 'Quản trị viên (Admin)',
    roleBlockManager: 'Quản lý khối (SM)',
    roleSiteStaff: 'Quản lý vùng (AM)',
    roleViewer: 'Chỉ xem (Ban Giám Đốc)',

    // Login
    loginTitle: 'Hệ thống Quản lý Suất ăn',
    loginSubtitle: 'Đăng nhập để xem Dashboard & Cảnh báo hàng ngày',
    username: 'Tên đăng nhập',
    password: 'Mật khẩu',
    loginBtn: 'Đăng nhập',
    loggingIn: 'Đang đăng nhập...',

    // Common
    refresh: 'Làm mới',
    update: 'Cập nhật',
    close: 'Đóng',
    day: 'Ngày',
    week: 'Tuần',
    month: 'Tháng',
    dayLower: 'ngày',
    weekLower: 'tuần',
    monthLower: 'tháng',
    prevSameDow: 'cùng thứ tuần trước',
    prevWeek: 'tuần trước',
    prevMonth: 'tháng trước',
    latestSuffix: ' - mới nhất',
    mtdSuffix: ' (MTD)',

    // Dashboard 1
    d1Title: 'Dashboard 1: Cảnh báo suất ăn',
    d1DataAsOf: 'Số liệu đến',
    d1ComparedTo: 'So với',
    d1TotalMeals: 'Tổng suất ăn',
    d1WeekdayAvg: 'TB ngày thường (T2–T6)',
    d1WeekdayAvgShort: 'TB ngày T2–T6',
    d1Threshold: 'Ngưỡng ≥',
    d1ActualLabel: 'Thực tế',
    d1Viewing: 'đang xem',
    d1RevShort: 'DT',
    d1RevUnit: 'tr',
    d1Plan: 'Kế hoạch',
    d1RevPlanShort: 'DT KH',
    d1AttPct: '% đạt kế hoạch',
    d1RevAttShort: 'DT đạt KH',
    d1Achieved: 'Đạt',
    d1NotAchieved: 'Chưa đạt',
    d1AlertSites: 'Địa điểm cảnh báo',
    d1KitchensUnit: 'bếp',
    d1RevAlertShort: 'Cảnh báo DT',
    d1ClosedShort: 'đóng',
    d1Yoy: 'So cùng kỳ năm trước (YoY)',
    d1LyShort: 'NT',
    d1RevYoyShort: 'DT YoY',
    d1Panel1Title: '1. Xu hướng',
    d1ByPeriod: 'theo',
    d1ThisPeriod: 'Kỳ này',
    d1PrevPeriod: 'Kỳ trước',
    d1TabPrev: 'Kỳ này vs Kỳ trước',
    d1TabIndustry: 'Theo Ngành nghề',
    d1Panel2Title: '2. So sánh Nhóm / FS',
    d1RowsUnit: 'dòng',
    d1ClickBadgeHint: 'Click nhãn cảnh báo xem bếp giảm',
    d1ColGroupFs: 'Nhóm / FS',
    d1ColTrend: 'Xu hướng',
    d1ColStatus: 'Trạng thái',
    d1Panel3Title: '3. Chi tiết theo Ngành nghề',
    d1IndustriesUnit: 'ngành',
    d1ClickRowHint: 'Click dòng xem bếp giảm',
    d1ColIndustry: 'Ngành nghề',
    d1Panel4Title: '4. Cảnh báo giảm ≥',
    d1SearchPlaceholder: 'Tìm địa điểm...',
    d1ColSite: 'Địa điểm',
    d1ColSiteCode: 'Địa điểm (Mã bếp)',
    d1ColAm: 'AM phụ trách',
    d1ColDiff: 'Chênh lệch',
    d1ColSeverity: 'Mức độ',
    d1NoAlerts: 'Không có địa điểm nào giảm vượt ngưỡng.',
    d1NoKitchensFilter: 'Không có bếp nào theo bộ lọc hiện tại.',
    d1StatusSevere: 'Nghiêm trọng',
    d1StatusWarn: 'Cảnh báo',
    d1StatusStable: 'Ổn định',
    d1DroppingBadge: 'bếp giảm',
    d1ModalScope: 'Phạm vi đang lọc',
    d1ModalPeriod: 'Kỳ',
    d1ModalListDiff: 'Chênh lệch danh sách đang xem',
    d1MealsUnit: 'suất',
    d1MealsPerDayUnit: 'suất/ngày',
    d1ModalTabAlerts: 'Cảnh báo giảm ≥',
    d1ModalTabDropping: 'Tất cả bếp giảm < 0%',
    d1ModalTabAll: 'Toàn bộ bếp',
    d1FilterWholeDashboard: 'Lọc toàn bộ Dashboard theo',
    d1NoTrendData: 'Chưa có dữ liệu xu hướng',
    d1NoIndustryData: 'Chưa có dữ liệu ngành nghề',
    d1IndustryPrefix: 'Ngành',

    // Dashboard 2
    d2Title: 'Dashboard 2: Thực trạng Suất ăn & Doanh thu',
    d2Subtitle: 'Tổng quan song song Suất ăn & Doanh thu · Bảng phân cấp 13 cột theo Nhóm A/B, Khối FS và Ngành nghề',
    d2Loading: 'Đang tổng hợp dữ liệu suất ăn & doanh thu...',
    d2MealBannerSub: 'Báo cáo suất ăn hàng ngày',
    d2RevBannerSub: 'Báo cáo doanh thu hàng ngày',
    d2MealUnit: 'Nghìn suất',
    d2RevUnit: 'Triệu đồng',
    d2ActualDay: 'Thực tế ngày',
    d2VsPlan: 'vs KH',
    d2PlanMetDay: 'Đạt KH ngày',
    d2Mtd: 'Lũy kế tháng',
    d2Completion: 'Tỉ lệ hoàn thành',
    d2Yoy: 'So với năm ngoái',
    d2BtnMeals: 'Suất ăn (Nghìn suất)',
    d2BtnRevenue: 'Doanh thu (Triệu đồng)',
    d2BtnSplit: 'Xem 2 cột song song',
    d2ToggleHint: 'Bấm thanh nhóm để thu gọn/mở rộng',
    d2CollapseAll: 'Thu gọn tất cả',
    d2ExpandAll: 'Mở tất cả',
    d2ColCategory: 'Phân loại',
    d2GroupToday: 'Hôm nay',
    d2GroupMtd: 'Lũy kế tháng',
    d2ColThisYear: 'Năm nay',
    d2ColPlan: 'Kế hoạch',
    d2ColVsPlan: 'So với KH',
    d2ColLastYear: 'Năm ngoái',
    d2ColVsLy: 'So với NT',
    d2ColSameDowLy: 'Cùng thứ NT',
    d2ColVsSameDow: 'So cùng thứ',
    d2CompanyTotal: 'TỔNG TOÀN CÔNG TY',
    d2SecGroup: 'NHÓM A / B',
    d2SecBlock: 'KHỐI ĐIỀU HÀNH',
    d2SecIndustry: 'NGÀNH NGHỀ',
    d2Footnote: '※ Chi tiết từng địa điểm xem tại mục Báo cáo Excel & Email hoặc Thực tế D-1. Bấm trực tiếp vào thẻ Tổng quan Suất ăn / Doanh thu phía trên để chuyển bảng nhanh.',

    // Mealcount HR / OT / Efficiency (New Screens 1 & 2)
    mcAllCompany: 'Toàn công ty',
    mcPeriodDay: 'Kỳ ngày',
    mcPeriodWeek: 'Kỳ tuần',
    mcPeriodMonth: 'Kỳ tháng',
    mcGroupLabel: 'Nhóm',
    mcBlockLabel: 'Điều hành',
    mcIndustryLabel: 'Ngành',
    mcAll: 'Tất cả',
    mcThresholdLabel: 'Ngưỡng %',
    mcDemoBanner: 'Dữ liệu dùng chung chưa đầy đủ (đang dùng số giả lập Nhân sự/OT), hãy nạp lại file Excel',
    mcUploadExcel: 'Nạp dữ liệu',
    mcTabUploadFile: 'Nạp file Excel (.xlsx)',
    mcTabGoogleSync: 'Đồng bộ Google Sheet',
    mcGoogleSheetUrl: 'Link Google Sheet (cần bật quyền xem công khai)',
    mcGoogleSheetDesc: 'Dán link Google Sheet chứa 2 sheet: Daily và OT_Plan (hoặc NhanSu, GioOT, Plan). Danh sách địa điểm (Master) được đồng bộ riêng theo Cơ cấu tổ chức. Dòng (VD) được bỏ qua.',
    mcGoogleAutoSync: 'Tự động đồng bộ định kỳ',
    mcGoogleInterval: 'Chu kỳ (phút)',
    mcGoogleSaveCfg: 'Lưu cấu hình',
    mcGoogleSyncNow: 'Đồng bộ ngay',
    mcGoogleSyncing: 'Đang đồng bộ...',
    mcGoogleLastSync: 'Đồng bộ gần nhất',
    mcDownloadTemplate: 'Tải file mẫu',
    mcUploadTitle: 'Nạp dữ liệu Nhân sự, Giờ OT & Kế hoạch OT (Excel)',
    mcUploadDesc: 'Tiêu chuẩn gồm 2 sheet: Daily (Date, code_number, location_name, Meals, Staff, OT) và OT_Plan (Date, Code, Site, Plan_OT). Danh sách địa điểm (Master) đồng bộ từ Cơ cấu tổ chức. Dòng bắt đầu bằng (VD) được bỏ qua.',
    mcDownloadReport: 'Tải báo cáo Excel',
    mcUploadSelectFile: 'Chọn file Excel (.xlsx)',
    mcUploadMonth: 'Tháng áp dụng cho Plan',
    mcUploading: 'Đang nạp...',
    mcUploadSubmit: 'Nạp dữ liệu',

    // Screen 1 (Mục 1 -> 6)
    mcS1Title: '1. So sánh suất ăn, nhân sự, OT với kỳ trước',
    mcMealsInDay: 'Suất ăn trong ngày',
    mcMealsAvgWeekday: 'Suất ăn TB ngày thường',
    mcStaffAvgWeekday: 'Nhân sự TB ngày thường',
    mcOtHours: 'Giờ OT',
    mcMeals: 'Suất ăn',
    mcStaff: 'Nhân sự',
    mcEfficiency: 'Hiệu suất',
    mcEfficiencyPerPerson: 'Hiệu suất / người',
    mcS2Title: '2. Xu hướng 30 ngày gần nhất (theo bộ lọc)',
    mcS2TitleWeek: '2. Xu hướng các tuần trong năm (theo bộ lọc)',
    mcS2TitleMonth: '2. Xu hướng 12 tháng trong năm (theo bộ lọc)',
    mcPartialPeriodNote: 'chưa đủ kỳ',
    mcS3Title: '3. Tổng hợp cảnh báo theo điều hành',
    mcScope: 'Phạm vi',
    mcMealDelta: 'Δ suất ăn',
    mcS4Title: '4. Xu hướng theo từng điều hành',
    mcS5Title: '5. Xu hướng theo nhóm ngành',
    mcS6Title: '6. Chi tiết địa điểm và mức cảnh báo (sắp theo mức độ nghiêm trọng)',
    mcTotalOtHours: 'Tổng giờ OT',
    mcAlertCol: 'Cảnh báo',
    mcDiagnosisCol: 'Nhận định',
    mcDiagNoMealDrop: 'Suất ăn không giảm',
    mcDiagCheckProd: 'Suất giảm nhưng nhân sự và OT không giảm: kiểm tra năng suất',
    mcDiagOtDownStaffFlat: 'OT giảm, nhân sự không giảm',
    mcDiagStaffDownOtFlat: 'Nhân sự giảm, OT không giảm',
    mcDiagSyncDrop: 'Giảm đồng bộ nhân sự và OT',

    // Screen 2 (7 KPI + Mục 6 -> 8)
    mcOtActualPrev: 'OT thực tế',
    mcOtPlanCurr: 'OT kế hoạch',
    mcOtForecastCurr: 'OT dự tính',
    mcHoursUnit: 'giờ',
    mcAccumulatedPrefix: 'lũy kế',
    mcDaysUnit: 'ngày',
    mcDiffVsPlan: 'CL so với kế hoạch',
    mcDiffVsPlanShort: 'CL so kế hoạch',
    mcDiffVsPrev: 'CL so với thực tế',
    mcDiffVsPrevShort: 'CL so',
    mcEffUnit: 'suất/người/ngày',
    mcVsPrevPrefix: 'so với',
    mcS2M6Title: '7. Xu hướng nhân sự, OT, hiệu suất theo tháng',
    mcS2M7Title: '8. Tổng hợp OT và hiệu suất theo toàn công ty và điều hành',
    mcS2M8Title: '9. Chi tiết OT và hiệu suất theo địa điểm (vượt kế hoạch xếp trên đầu, cuộn để xem phần còn lại)',
    mcColActual: 'Thực tế',
    mcColPlan: 'Kế hoạch',
    mcColForecast: 'Dự tính',
    mcQuickConfirm: 'Xác nhận nhanh',
    mcViewOverSites: 'Xem bếp vượt',
    mcViewSites: 'Xem bếp',
    mcOtTrendMonthly: 'Xu hướng OT (theo tháng)',
    mcStaffTrendMonthly: 'Xu hướng nhân sự (theo tháng)',
    mcOtWithinPlan: 'Trong kế hoạch',
    mcOtOverPlan: 'Vượt kế hoạch',
    mcOtCriticalOver: 'Vượt nghiêm trọng',
    mcFormulaFootnote: 'OT dự tính = OT lũy kế từ đầu tháng + (TB OT ngày thường × số ngày thường còn lại) + (TB OT thứ 7 × số thứ 7 còn lại) + (TB OT chủ nhật × số chủ nhật còn lại). Hiệu suất = suất ăn TB ngày thường / nhân sự TB ngày thường trong tháng (tháng hiện tại tính đến ngày tham chiếu). Trạng thái: dự tính vượt kế hoạch dưới 10% là Vượt kế hoạch, trên 10% là Vượt nghiêm trọng. Kế hoạch OT trong bản mẫu là số giả lập, nạp file plan (Site, Value) để dùng số thật.',
    mcFilterByBlockActive: 'Đang lọc theo',
    mcClearBlockFilter: 'Xem tất cả điều hành',
    mcTabMeals: 'Suất ăn',
    mcTabHrOt: 'Nhân sự & OT',
    mcQuickRedNote: 'Dòng đỏ: suất ăn giảm nhưng nhân sự và OT không giảm',
    mcQuickNoDrop: 'Không có địa điểm nào giảm suất ăn',
    mcQuickAlertCountSuffix: 'địa điểm ở mức cảnh báo/nghiêm trọng',
    mcQuickOverOtSuffix: 'địa điểm vượt kế hoạch OT',
  },

  en: {
    // App & Sidebar
    appTitle: 'Mealcount',
    appSubtitle: 'Meals, Headcount & OT',
    loadingSystem: 'Loading system...',
    navDashboard1: 'Mealcount Dashboard',
    navDashboard2: 'OT Forecast & Efficiency',
    navMeals: 'Actuals D-1 (Meals & Rev)',
    navStandards: 'Plan & Last Year',
    navReports: 'Excel Reports & Email',
    navAlerts: 'Zalo / Kakao Alerts',
    navOrg: 'Organization (SM/AM)',
    navUsers: 'Users & Permissions',
    allBlocksScope: 'All Operating Blocks',
    logout: 'Sign out',
    collapseSidebar: 'Collapse sidebar',
    expandSidebar: 'Expand sidebar',
    languageLabel: 'Language',
    roleAdmin: 'Administrator',
    roleBlockManager: 'Block Manager (SM)',
    roleSiteStaff: 'Area Manager (AM)',
    roleViewer: 'Executive Viewer',

    // Login
    loginTitle: 'Mealcount Management System',
    loginSubtitle: 'Sign in to access Daily Dashboards & Alerts',
    username: 'Username',
    password: 'Password',
    loginBtn: 'Sign in',
    loggingIn: 'Signing in...',

    // Common
    refresh: 'Refresh',
    update: 'Update',
    close: 'Close',
    day: 'Day',
    week: 'Week',
    month: 'Month',
    dayLower: 'day',
    weekLower: 'week',
    monthLower: 'month',
    prevSameDow: 'same weekday last week',
    prevWeek: 'last week',
    prevMonth: 'last month',
    latestSuffix: ' - latest',
    mtdSuffix: ' (MTD)',

    // Dashboard 1
    d1Title: 'Dashboard 1: Meal Alert Cockpit',
    d1DataAsOf: 'Data as of',
    d1ComparedTo: 'vs',
    d1TotalMeals: 'Total Meals',
    d1WeekdayAvg: 'Weekday Avg (Mon–Fri)',
    d1WeekdayAvgShort: 'Weekday Avg (Mon–Fri)',
    d1Threshold: 'Drop ≥',
    d1ActualLabel: 'Actual',
    d1Viewing: 'selected',
    d1RevShort: 'Rev',
    d1RevUnit: 'M',
    d1Plan: 'Plan',
    d1RevPlanShort: 'Plan Rev',
    d1AttPct: '% Plan Achieved',
    d1RevAttShort: 'Rev % Plan',
    d1Achieved: 'On target',
    d1NotAchieved: 'Below plan',
    d1AlertSites: 'Alert Sites',
    d1KitchensUnit: 'sites',
    d1RevAlertShort: 'Rev Alerts',
    d1ClosedShort: 'closed',
    d1Yoy: 'Year-over-Year (YoY)',
    d1LyShort: 'LY',
    d1RevYoyShort: 'Rev YoY',
    d1Panel1Title: '1. Trend',
    d1ByPeriod: 'by',
    d1ThisPeriod: 'Current',
    d1PrevPeriod: 'Previous',
    d1TabPrev: 'Current vs Previous',
    d1TabIndustry: 'By Industry',
    d1Panel2Title: '2. Group / FS Comparison',
    d1RowsUnit: 'rows',
    d1ClickBadgeHint: 'Click alert badge to inspect sites',
    d1ColGroupFs: 'Group / FS',
    d1ColTrend: 'Trend',
    d1ColStatus: 'Status',
    d1Panel3Title: '3. Industry Breakdown',
    d1IndustriesUnit: 'industries',
    d1ClickRowHint: 'Click row to inspect sites',
    d1ColIndustry: 'Industry',
    d1Panel4Title: '4. Drop Alerts ≥',
    d1SearchPlaceholder: 'Search site...',
    d1ColSite: 'Site',
    d1ColSiteCode: 'Site (Code)',
    d1ColAm: 'Area Manager',
    d1ColDiff: 'Variance',
    d1ColSeverity: 'Severity',
    d1NoAlerts: 'No sites exceeded the drop threshold.',
    d1NoKitchensFilter: 'No sites match the current filter.',
    d1StatusSevere: 'Critical',
    d1StatusWarn: 'Warning',
    d1StatusStable: 'Stable',
    d1DroppingBadge: 'dropping',
    d1ModalScope: 'Active Scope',
    d1ModalPeriod: 'Period',
    d1ModalListDiff: 'Total variance in list',
    d1MealsUnit: 'meals',
    d1MealsPerDayUnit: 'meals/day',
    d1ModalTabAlerts: 'Alerts ≥',
    d1ModalTabDropping: 'All Dropping (< 0%)',
    d1ModalTabAll: 'All Sites',
    d1FilterWholeDashboard: 'Filter entire Dashboard by',
    d1NoTrendData: 'No trend data available',
    d1NoIndustryData: 'No industry data available',
    d1IndustryPrefix: 'Industry',

    // Dashboard 2
    d2Title: 'Dashboard 2: Daily Meal & Revenue Status',
    d2Subtitle: 'Side-by-side Meal & Revenue Overview · 13-column breakdown by Group A/B, FS Blocks & Industry',
    d2Loading: 'Aggregating meal & revenue data...',
    d2MealBannerSub: 'Daily Meal Report',
    d2RevBannerSub: 'Daily Revenue Report',
    d2MealUnit: 'K Meals',
    d2RevUnit: 'M VND',
    d2ActualDay: 'Actual on',
    d2VsPlan: 'vs Plan',
    d2PlanMetDay: 'Plan Met',
    d2Mtd: 'Month-to-Date',
    d2Completion: 'Achievement',
    d2Yoy: 'vs Last Year',
    d2BtnMeals: 'Meals (K Meals)',
    d2BtnRevenue: 'Revenue (M VND)',
    d2BtnSplit: 'Side-by-Side View',
    d2ToggleHint: 'Click section bar to expand/collapse',
    d2CollapseAll: 'Collapse All',
    d2ExpandAll: 'Expand All',
    d2ColCategory: 'Category',
    d2GroupToday: 'Today',
    d2GroupMtd: 'Month-to-Date',
    d2ColThisYear: 'Actual',
    d2ColPlan: 'Plan',
    d2ColVsPlan: 'vs Plan',
    d2ColLastYear: 'Last Year',
    d2ColVsLy: 'vs LY',
    d2ColSameDowLy: 'Same DOW LY',
    d2ColVsSameDow: 'vs Same DOW',
    d2CompanyTotal: 'COMPANY TOTAL',
    d2SecGroup: 'GROUP A / B',
    d2SecBlock: 'OPERATING BLOCKS',
    d2SecIndustry: 'INDUSTRIES',
    d2Footnote: '※ See Excel Reports or Actuals D-1 for site-level details. Click either top summary card to quickly switch tables.',

    // Mealcount HR / OT / Efficiency (New Screens 1 & 2)
    mcAllCompany: 'All Company',
    mcPeriodDay: 'Daily',
    mcPeriodWeek: 'Weekly',
    mcPeriodMonth: 'Monthly',
    mcGroupLabel: 'Group',
    mcBlockLabel: 'Block',
    mcIndustryLabel: 'Industry',
    mcAll: 'All',
    mcThresholdLabel: 'Threshold %',
    mcDemoBanner: 'Shared HR/OT data is simulated or incomplete — please upload Excel to use actual figures',
    mcUploadExcel: 'Import Data',
    mcTabUploadFile: 'Upload Excel (.xlsx)',
    mcTabGoogleSync: 'Google Sheet Sync',
    mcGoogleSheetUrl: 'Google Sheet URL (Anyone with the link can view)',
    mcGoogleSheetDesc: 'Paste the Google Sheet URL containing 2 sheets: Daily and OT_Plan. Master site structure is synced separately via Organization Structure. Rows starting with (VD) are skipped.',
    mcGoogleAutoSync: 'Enable auto-sync',
    mcGoogleInterval: 'Interval (mins)',
    mcGoogleSaveCfg: 'Save Config',
    mcGoogleSyncNow: 'Sync Now',
    mcGoogleSyncing: 'Syncing...',
    mcGoogleLastSync: 'Last sync',
    mcDownloadTemplate: 'Download Template',
    mcUploadTitle: 'Upload Headcount, OT Hours & OT Plan (Excel)',
    mcUploadDesc: 'Standard .xlsx includes 2 sheets: Daily (Date, code_number, location_name, Meals, Staff, OT) and OT_Plan (Date, Code, Site, Plan_OT). Master sites are synced via Organization Structure. Rows starting with (VD) are skipped.',
    mcDownloadReport: 'Download Excel Report',
    mcUploadSelectFile: 'Select Excel file (.xlsx)',
    mcUploadMonth: 'Target Month for Plan',
    mcUploading: 'Uploading...',
    mcUploadSubmit: 'Import Data',

    // Screen 1
    mcS1Title: '1. Meals, Headcount & OT vs Previous Period',
    mcMealsInDay: 'Daily Meals',
    mcMealsAvgWeekday: 'Weekday Avg Meals',
    mcStaffAvgWeekday: 'Weekday Avg Headcount',
    mcOtHours: 'OT Hours',
    mcMeals: 'Meals',
    mcStaff: 'Headcount',
    mcEfficiency: 'Efficiency',
    mcEfficiencyPerPerson: 'Efficiency / Person',
    mcS2Title: '2. Last 30-Day Trend (Filtered)',
    mcS2TitleWeek: '2. Weekly Trend This Year (Filtered)',
    mcS2TitleMonth: '2. Monthly Trend This Year (Filtered)',
    mcPartialPeriodNote: 'incomplete period',
    mcS3Title: '3. Alert Summary by Operating Block',
    mcScope: 'Scope',
    mcMealDelta: 'Δ Meals',
    mcS4Title: '4. Trends by Operating Block (separate lines per metric with value labels)',
    mcS5Title: '5. Trends by Industry Group (separate lines per metric, full tooltip data)',
    mcS6Title: '6. Site Details & Alert Levels (sorted by severity)',
    mcTotalOtHours: 'Total OT Hours',
    mcAlertCol: 'Alert',
    mcDiagnosisCol: 'Diagnosis',
    mcDiagNoMealDrop: 'Meals did not drop',
    mcDiagCheckProd: 'Meals dropped while headcount & OT did not: check productivity',
    mcDiagOtDownStaffFlat: 'OT decreased, headcount unchanged',
    mcDiagStaffDownOtFlat: 'Headcount decreased, OT unchanged',
    mcDiagSyncDrop: 'Headcount and OT decreased in sync',

    // Screen 2
    mcOtActualPrev: 'Actual OT',
    mcOtPlanCurr: 'Planned OT',
    mcOtForecastCurr: 'Forecast OT',
    mcHoursUnit: 'hrs',
    mcAccumulatedPrefix: 'YTD',
    mcDaysUnit: 'days',
    mcDiffVsPlan: 'Variance vs Plan',
    mcDiffVsPlanShort: 'vs Plan',
    mcDiffVsPrev: 'Variance vs Actual',
    mcDiffVsPrevShort: 'vs',
    mcEffUnit: 'meals/person/day',
    mcVsPrevPrefix: 'vs',
    mcS2M6Title: '7. Monthly Headcount, OT & Efficiency Trend',
    mcS2M7Title: '8. OT & Efficiency Summary — Company & Operating Blocks',
    mcS2M8Title: '9. Site-Level OT & Efficiency Details (over-plan sites on top, scroll for more)',
    mcColActual: 'Actual',
    mcColPlan: 'Plan',
    mcColForecast: 'Forecast',
    mcQuickConfirm: 'Quick Check',
    mcViewOverSites: 'Check over-plan',
    mcViewSites: 'Inspect sites',
    mcOtTrendMonthly: 'OT Trend (Monthly)',
    mcStaffTrendMonthly: 'Headcount Trend (Monthly)',
    mcOtWithinPlan: 'Within Plan',
    mcOtOverPlan: 'Over Plan',
    mcOtCriticalOver: 'Critical Over',
    mcFormulaFootnote: 'Forecast OT = YTD OT + (Weekday Avg OT × remaining weekdays) + (Sat Avg OT × remaining Saturdays) + (Sun Avg OT × remaining Sundays). Efficiency = Weekday Avg Meals / Weekday Avg Headcount in the month (current month up to reference date). Status: >0% to ≤10% over plan = Over Plan; >10% over plan = Critical Over. Sample OT plan is simulated; upload a Plan file (Site, Value) for actuals.',
    mcFilterByBlockActive: 'Filtered by',
    mcClearBlockFilter: 'Show all blocks',
    mcTabMeals: 'Meals',
    mcTabHrOt: 'HR & OT',
    mcQuickRedNote: 'Red rows: meals dropped while headcount & OT did not decrease',
    mcQuickNoDrop: 'No sites with meal drop',
    mcQuickAlertCountSuffix: 'sites at warning/critical level',
    mcQuickOverOtSuffix: 'sites over OT plan',
  },

  ko: {
    // App & Sidebar
    appTitle: 'Mealcount',
    appSubtitle: '식수·인원·OT 관리',
    loadingSystem: '시스템 불러오는 중...',
    navDashboard1: 'Mealcount 대시보드',
    navDashboard2: '월간 OT 예측 & 효율',
    navMeals: 'D-1 실적 (식수 & 매출)',
    navStandards: '계획 및 전년 실적',
    navReports: '엑셀 보고서 & 이메일',
    navAlerts: 'Zalo / Kakao 경보',
    navOrg: '조직 구조 (SM/AM)',
    navUsers: '계정 및 권한 관리',
    allBlocksScope: '전체 운영그룹',
    logout: '로그아웃',
    collapseSidebar: '사이드바 접기',
    expandSidebar: '사이드바 펼치기',
    languageLabel: '언어',
    roleAdmin: '시스템 관리자 (Admin)',
    roleBlockManager: '운영팀장 (SM)',
    roleSiteStaff: '지역 관리자 (AM)',
    roleViewer: '경영진 (조회 전용)',

    // Login
    loginTitle: '식수 관리 및 경보 시스템',
    loginSubtitle: '대시보드 및 일간 경보 확인을 위해 로그인하세요',
    username: '아이디',
    password: '비밀번호',
    loginBtn: '로그인',
    loggingIn: '로그인 중...',

    // Common
    refresh: '새로고침',
    update: '업데이트',
    close: '닫기',
    day: '일간',
    week: '주간',
    month: '월간',
    dayLower: '일',
    weekLower: '주',
    monthLower: '월',
    prevSameDow: '전주 동요일',
    prevWeek: '전주',
    prevMonth: '전월',
    latestSuffix: ' - 최신',
    mtdSuffix: ' (누계)',

    // Dashboard 1
    d1Title: '대시보드 1: 식수 경보 현황',
    d1DataAsOf: '기준일',
    d1ComparedTo: '비교 기준:',
    d1TotalMeals: '총 식수',
    d1WeekdayAvg: '평일 평균 (월~금)',
    d1WeekdayAvgShort: '평일 평균 (월~금)',
    d1Threshold: '감소 기준 ≥',
    d1ActualLabel: '실적',
    d1Viewing: '조회',
    d1RevShort: '매출',
    d1RevUnit: '백만',
    d1Plan: '계획',
    d1RevPlanShort: '매출 계획',
    d1AttPct: '계획 달성률',
    d1RevAttShort: '매출 달성률',
    d1Achieved: '달성',
    d1NotAchieved: '미달',
    d1AlertSites: '경보 사업장',
    d1KitchensUnit: '개소',
    d1RevAlertShort: '매출 경보',
    d1ClosedShort: '폐점',
    d1Yoy: '전년 동기 대비 (YoY)',
    d1LyShort: '전년',
    d1RevYoyShort: '매출 YoY',
    d1Panel1Title: '1. 식수 추이',
    d1ByPeriod: '기준:',
    d1ThisPeriod: '당기',
    d1PrevPeriod: '전기',
    d1TabPrev: '당기 vs 전기',
    d1TabIndustry: '업종별 추이',
    d1Panel2Title: '2. 그룹 / 운영팀(FS) 비교',
    d1RowsUnit: '항목',
    d1ClickBadgeHint: '경보 배지 클릭 시 감소 사업장 확인',
    d1ColGroupFs: '그룹 / FS',
    d1ColTrend: '추이',
    d1ColStatus: '상태',
    d1Panel3Title: '3. 업종별 상세 현황',
    d1IndustriesUnit: '개 업종',
    d1ClickRowHint: '행 클릭 시 감소 사업장 확인',
    d1ColIndustry: '업종',
    d1Panel4Title: '4. 식수 감소 경보 ≥',
    d1SearchPlaceholder: '사업장 검색...',
    d1ColSite: '사업장',
    d1ColSiteCode: '사업장 (코드)',
    d1ColAm: '담당 AM',
    d1ColDiff: '증감',
    d1ColSeverity: '심각도',
    d1NoAlerts: '기준 이상 감소한 사업장이 없습니다.',
    d1NoKitchensFilter: '현재 필터에 해당하는 사업장이 없습니다.',
    d1StatusSevere: '심각',
    d1StatusWarn: '경고',
    d1StatusStable: '안정',
    d1DroppingBadge: '개소 감소',
    d1ModalScope: '조회 범위',
    d1ModalPeriod: '조회 기간',
    d1ModalListDiff: '목록 내 총 증감',
    d1MealsUnit: '식',
    d1MealsPerDayUnit: '식/일',
    d1ModalTabAlerts: '경보 감소 ≥',
    d1ModalTabDropping: '전체 감소 (< 0%)',
    d1ModalTabAll: '전체 사업장',
    d1FilterWholeDashboard: '이 범위로 전체 대시보드 필터',
    d1NoTrendData: '추이 데이터가 없습니다',
    d1NoIndustryData: '업종 데이터가 없습니다',
    d1IndustryPrefix: '업종',

    // Dashboard 2
    d2Title: '대시보드 2: 일간 식수 및 매출 현황',
    d2Subtitle: '식수·매출 핵심 요약 및 그룹 A/B · 운영팀(FS) · 업종별 13개 항목 상세 비교',
    d2Loading: '식수 및 매출 데이터를 집계하는 중...',
    d2MealBannerSub: '일간 식수 보고서',
    d2RevBannerSub: '일간 매출 보고서',
    d2MealUnit: '천식',
    d2RevUnit: '백만동',
    d2ActualDay: '당일 실적',
    d2VsPlan: '계획비',
    d2PlanMetDay: '계획 달성',
    d2Mtd: '월 누계',
    d2Completion: '달성률',
    d2Yoy: '전년비',
    d2BtnMeals: '식수 (천식)',
    d2BtnRevenue: '매출 (백만동)',
    d2BtnSplit: '2단 병렬 보기',
    d2ToggleHint: '그룹 바를 클릭하여 접기/펼치기',
    d2CollapseAll: '모두 접기',
    d2ExpandAll: '모두 펼치기',
    d2ColCategory: '구분',
    d2GroupToday: '당일',
    d2GroupMtd: '월 누계',
    d2ColThisYear: '금년',
    d2ColPlan: '계획',
    d2ColVsPlan: '계획비',
    d2ColLastYear: '전년',
    d2ColVsLy: '전년비',
    d2ColSameDowLy: '전년 동요일',
    d2ColVsSameDow: '동요일비',
    d2CompanyTotal: '전체 합계',
    d2SecGroup: '그룹 A / B',
    d2SecBlock: '운영팀 (FS)',
    d2SecIndustry: '업종별',
    d2Footnote: '※ 사업장별 세부 내역은 엑셀 보고서 또는 D-1 실적 메뉴를 참조하세요. 상단 식수/매출 카드를 클릭하면 표가 즉시 전환됩니다.',

    // Mealcount HR / OT / Efficiency (New Screens 1 & 2)
    mcAllCompany: '법인 전체',
    mcPeriodDay: '일간',
    mcPeriodWeek: '주간',
    mcPeriodMonth: '월간',
    mcGroupLabel: '그룹',
    mcBlockLabel: '운영그룹',
    mcIndustryLabel: '업종',
    mcAll: '전체',
    mcThresholdLabel: '기준 %',
    mcDemoBanner: '공용 인원/OT 데이터가 샘플이거나 미완료 상태입니다. 엑셀 파일을 업로드해 주세요',
    mcUploadExcel: '데이터 가져오기',
    mcTabUploadFile: '엑셀 파일 업로드 (.xlsx)',
    mcTabGoogleSync: 'Google 시트 동기화',
    mcGoogleSheetUrl: 'Google 시트 링크 (링크가 있는 모든 사용자 보기 허용)',
    mcGoogleSheetDesc: 'Daily, OT_Plan 2개 시트가 포함된 Google 시트 URL을 입력하세요. 사업장 마스터는 조직도에서 별도 동기화되며, (VD) 예시 행은 자동 제외됩니다.',
    mcGoogleAutoSync: '정기 자동 동기화 사용',
    mcGoogleInterval: '동기화 주기(분)',
    mcGoogleSaveCfg: '설정 저장',
    mcGoogleSyncNow: '지금 동기화',
    mcGoogleSyncing: '동기화 중...',
    mcGoogleLastSync: '최근 동기화',
    mcDownloadTemplate: '양식 다운로드',
    mcDownloadReport: '엑셀 보고서 다운로드',
    mcUploadTitle: '인원·OT 시간·월간 OT 계획 엑셀 업로드',
    mcUploadDesc: '표준 .xlsx 2개 시트: Daily(Date, code_number, location_name, Meals, Staff, OT), OT_Plan(Date, Code, Site, Plan_OT). 사업장 마스터는 조직도에서 동기화되며 (VD) 행은 건너뜁니다.',
    mcUploadSelectFile: '엑셀 파일 선택 (.xlsx)',
    mcUploadMonth: 'Plan 적용 월',
    mcUploading: '업로드 중...',
    mcUploadSubmit: '데이터 반영',

    // Screen 1
    mcS1Title: '1. 전기 대비 식수, 인력, OT추이',
    mcMealsInDay: '당일 식수',
    mcMealsAvgWeekday: '평일 평균 식수',
    mcStaffAvgWeekday: '평일평균 근무 인력',
    mcOtHours: 'OT 시간',
    mcMeals: '식수',
    mcStaff: '근무 인력',
    mcEfficiency: '인당커버 식수',
    mcEfficiencyPerPerson: '인당커버 식수',
    mcS2Title: '2. 최근 30일 추이',
    mcS2TitleWeek: '2. 주별 추이',
    mcS2TitleMonth: '2. 월별 추이',
    mcPartialPeriodNote: '미완결 기간',
    mcS3Title: '3. 운영그룹별 현황',
    mcScope: '구분',
    mcMealDelta: 'Δ 식수',
    mcS4Title: '4. 운영그룹별 추이',
    mcS5Title: '5. 업종별 추이',
    mcS6Title: '6. 사업장별 상세 현황 및 경보 수준 (심각도순 정렬)',
    mcTotalOtHours: '총 OT 시간',
    mcAlertCol: '경보',
    mcDiagnosisCol: '판단',
    mcDiagNoMealDrop: '식수 감소 없음',
    mcDiagCheckProd: '식수 감소에도 근무 인력·OT 미감소: 생산성 점검 필요',
    mcDiagOtDownStaffFlat: 'OT 감소, 근무 인력 변동 없음',
    mcDiagStaffDownOtFlat: '근무 인력 감소, OT 변동 없음',
    mcDiagSyncDrop: '근무 인력 및 OT 동반 감소',

    // Screen 2
    mcOtActualPrev: 'OT 실적',
    mcOtPlanCurr: 'OT계획',
    mcOtForecastCurr: 'OT 예상',
    mcHoursUnit: '시간',
    mcAccumulatedPrefix: '누계',
    mcDaysUnit: '일',
    mcDiffVsPlan: '계획 대비',
    mcDiffVsPlanShort: '계획 대비',
    mcDiffVsPrev: '실적 대비',
    mcDiffVsPrevShort: '대비',
    mcEffUnit: '식/인/일',
    mcVsPrevPrefix: '대비',
    mcS2M6Title: '7. 월별 인력, OT, 인당커버 식수 추이',
    mcS2M7Title: '8. 법인 전체 및 운영그룹별 OT 및 인당커버 식수 추세',
    mcS2M8Title: '9. 사업장별 OT·인당커버 식수 상세 (계획 초과 사업장 우선 정렬, 스크롤하여 확인)',
    mcColActual: '실적',
    mcColPlan: '계획',
    mcColForecast: '예상',
    mcQuickConfirm: '빠른 확인',
    mcViewOverSites: '초과 확인',
    mcViewSites: '사업장 보기',
    mcOtTrendMonthly: 'OT 추이 (월별)',
    mcStaffTrendMonthly: '근무 인력 추이 (월별)',
    mcOtWithinPlan: '계획 내',
    mcOtOverPlan: '계획 초과',
    mcOtCriticalOver: '심각 초과',
    mcFormulaFootnote: 'OT dự tính = OT lũy kế từ đầu tháng + (TB OT ngày thường × số ngày thường còn lại) + (TB OT thứ 7 × số thứ 7 còn lại) + (TB OT chủ nhật × số chủ nhật còn lại). Hiệu suất = suất ăn TB ngày thường / nhân sự TB ngày thường trong tháng (tháng hiện tại tính đến ngày tham chiếu). Trạng thái: dự tính vượt kế hoạch dưới 10% là Vượt kế hoạch, trên 10% là Vượt nghiêm trọng. Kế hoạch OT trong bản mẫu là số giả lập, nạp file plan (Site, Value) để dùng số thật.',
    mcFilterByBlockActive: '운영그룹 필터:',
    mcClearBlockFilter: '전체 운영그룹 보기',
    mcTabMeals: '식수',
    mcTabHrOt: '인력 & OT',
    mcQuickRedNote: '적색: 식수 감소, 인력·OT 유지',
    mcQuickNoDrop: '식수 감소 사업장 없음',
    mcQuickAlertCountSuffix: '개소 경고/심각',
    mcQuickOverOtSuffix: '개소 OT 계획 초과',
  },
};

const SCOPE_LABELS = {
  all: { vi: 'Cả công ty', en: 'All Company', ko: '전체' },
  A: { vi: 'Nhóm A', en: 'Group A', ko: '그룹 A' },
  B: { vi: 'Nhóm B', en: 'Group B', ko: '그룹 B' },
  FS1: { vi: 'FS 1', en: 'FS 1', ko: 'FS 1' },
  FS2: { vi: 'FS 2', en: 'FS 2', ko: 'FS 2' },
  FS3: { vi: 'FS 3', en: 'FS 3', ko: 'FS 3' },
  FS4: { vi: 'FS 4', en: 'FS 4', ko: 'FS 4' },
  FS5: { vi: 'FS 5', en: 'FS 5', ko: 'FS 5' },
  'Chi nhánh HCM': { vi: 'HCM', en: 'HCM', ko: 'HCM' },
};

const INDUSTRY_LABELS = {
  'Sản xuất_Bán dẫn': { en: 'Mfg_Semiconductor', ko: '제조_반도체' },
  'Sản xuất_Đồ dùng sinh hoạt': { en: 'Mfg_Home Appliances', ko: '제조_생활가전' },
  'Sản xuất_Điện thoại': { en: 'Mfg_Mobile', ko: '제조_휴대폰' },
  'Sản xuất_Thiết bị/xây dựng': { en: 'Mfg_Equipment/Const.', ko: '제조_설비/건설' },
  'Sản xuất_Sản xuất': { en: 'Mfg_General', ko: '제조_일반' },
  'Sản xuất_Khác': { en: 'Mfg_Others', ko: '제조_기타' },
  'Sản xuất_Điện cơ': { en: 'Mfg_Electromechanics', ko: '제조_전기' },
  'Sản xuất_Ô tô': { en: 'Mfg_Automotive', ko: '제조_자동차' },
  'Sản xuất_Thực phẩm/thuốc': { en: 'Mfg_Food/Pharma', ko: '제조_식품/제약' },
  'Sản xuất_Hóa chất': { en: 'Mfg_Chemical', ko: '제조_화학' },
  'Sản xuất_Kim loại': { en: 'Mfg_Metal', ko: '제조_금속' },
  'Văn phòng_Tài chính': { en: 'Office_Finance', ko: '오피스_금융' },
  'Văn phòng_Nghiên cứu': { en: 'Office_R&D', ko: '오피스_연구' },
  'Nhà hàng': { en: 'Restaurant', ko: '레스토랑' },
  Khác: { en: 'Others', ko: '기타' },
};

const DOW_LABELS = {
  vi: ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  ko: ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'],
};

const DOW_SHORT = {
  vi: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  ko: ['일', '월', '화', '수', '목', '금', '토'],
};

const I18nContext = createContext(null);

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    const saved = localStorage.getItem(LANG_KEY);
    return ['vi', 'en', 'ko'].includes(saved) ? saved : 'vi';
  });

  const setLang = (next) => {
    if (!['vi', 'en', 'ko'].includes(next)) return;
    localStorage.setItem(LANG_KEY, next);
    setLangState(next);
  };

  const t = (key) => (DICT[lang] && DICT[lang][key]) || DICT.vi[key] || key;

  const tScope = (scopeKey, fallbackLabel = '') => {
    const entry = SCOPE_LABELS[scopeKey];
    if (entry) return entry[lang] || entry.vi;
    return fallbackLabel || scopeKey;
  };

  const tIndustry = (ind) => {
    if (lang === 'vi' || !ind) return ind;
    const entry = INDUSTRY_LABELS[ind];
    return entry ? entry[lang] || ind : ind;
  };

  const tDow = (dayIdx, short = false) => {
    const arr = short ? DOW_SHORT[lang] || DOW_SHORT.vi : DOW_LABELS[lang] || DOW_LABELS.vi;
    return arr[dayIdx] || '';
  };

  const tRole = (role) => {
    if (role === 'admin') return t('roleAdmin');
    if (role === 'block_manager') return t('roleBlockManager');
    if (role === 'site_staff') return t('roleSiteStaff');
    return t('roleViewer');
  };

  const formatPeriodOption = (label) => {
    if (lang === 'vi' || !label) return label;
    let s = label;
    if (lang === 'en') {
      s = s
        .replace(/^Ngày /, 'Date ')
        .replace(/^Tuần /, 'Week ')
        .replace(/^Tháng /, 'Month ')
        .replace(' - mới nhất', ' - latest')
        .replace('(CN)', '(Sun)')
        .replace('(T2)', '(Mon)')
        .replace('(T3)', '(Tue)')
        .replace('(T4)', '(Wed)')
        .replace('(T5)', '(Thu)')
        .replace('(T6)', '(Fri)')
        .replace('(T7)', '(Sat)');
    } else if (lang === 'ko') {
      s = s
        .replace(/^Ngày /, '')
        .replace(/^Tuần /, '주간 ')
        .replace(/^Tháng /, '월간 ')
        .replace(' - mới nhất', ' - 최신')
        .replace(' (MTD)', ' (누계)')
        .replace('(CN)', '(일)')
        .replace('(T2)', '(월)')
        .replace('(T3)', '(화)')
        .replace('(T4)', '(수)')
        .replace('(T5)', '(목)')
        .replace('(T6)', '(금)')
        .replace('(T7)', '(토)');
    }
    return s;
  };

  const formatMonthLabel = (label) => {
    if (!label) return '';
    if (lang === 'ko') {
      return String(label).replace(/^(?:Th|T)(\d+)(\*?)$/, '$1월$2');
    }
    return label;
  };

  const formatTrendLabel = (label, periodKind = 'day') => {
    if (!label) return '';
    if (lang === 'ko' && periodKind === 'month') {
      return String(label).replace(/^(?:Th|T)(\d+)(\*?)$/, '$1월$2');
    }
    // Week labels (T1, T2, ...) stay unchanged per Rule 9.2
    return label;
  };

  return (
    <I18nContext.Provider
      value={{
        lang,
        setLang,
        t,
        tScope,
        tIndustry,
        tDow,
        tRole,
        formatPeriodOption,
        formatMonthLabel,
        formatTrendLabel,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}

/* Crisp Inline SVG Flags (renders sharply on Windows without missing emoji boxes) */
function FlagVN({ className = 'w-5 h-3.5' }) {
  return (
    <svg viewBox="0 0 30 20" className={className} aria-hidden="true">
      <rect width="30" height="20" rx="2" fill="#da251d" />
      <polygon
        points="15,4 16.76,9.42 22.46,9.42 17.85,12.77 19.61,18.19 15,14.84 10.39,18.19 12.15,12.77 7.54,9.42 13.24,9.42"
        fill="#ffff00"
      />
    </svg>
  );
}

function FlagUS({ className = 'w-5 h-3.5' }) {
  return (
    <svg viewBox="0 0 30 20" className={className} aria-hidden="true">
      <rect width="30" height="20" rx="2" fill="#ffffff" />
      <rect y="0" width="30" height="2.8" fill="#b22234" />
      <rect y="5.6" width="30" height="2.8" fill="#b22234" />
      <rect y="11.2" width="30" height="2.8" fill="#b22234" />
      <rect y="16.8" width="30" height="3.2" fill="#b22234" />
      <rect width="13" height="11.2" fill="#3c3b6e" />
      <g fill="#ffffff">
        <circle cx="3" cy="2.8" r="0.8" />
        <circle cx="6.5" cy="2.8" r="0.8" />
        <circle cx="10" cy="2.8" r="0.8" />
        <circle cx="4.75" cy="5.6" r="0.8" />
        <circle cx="8.25" cy="5.6" r="0.8" />
        <circle cx="3" cy="8.4" r="0.8" />
        <circle cx="6.5" cy="8.4" r="0.8" />
        <circle cx="10" cy="8.4" r="0.8" />
      </g>
    </svg>
  );
}

function FlagKR({ className = 'w-5 h-3.5' }) {
  return (
    <svg viewBox="0 0 30 20" className={className} aria-hidden="true">
      <rect width="30" height="20" rx="2" fill="#ffffff" stroke="#e2e8f0" strokeWidth="0.6" />
      <circle cx="15" cy="10" r="4.5" fill="#cd2e3a" />
      <path d="M10.5,10 A4.5,4.5 0 0,0 19.5,10 A2.25,2.25 0 0,0 15,10 A2.25,2.25 0 0,1 10.5,10 Z" fill="#0047a0" />
      {/* Simplified corner trigrams */}
      <g stroke="#111827" strokeWidth="1" strokeLinecap="square">
        <line x1="5" y1="5" x2="8" y2="3" />
        <line x1="5.8" y1="6.2" x2="8.8" y2="4.2" />
        <line x1="22" y1="3" x2="25" y2="5" />
        <line x1="21.2" y1="4.2" x2="24.2" y2="6.2" />
        <line x1="5" y1="15" x2="8" y2="17" />
        <line x1="5.8" y1="13.8" x2="8.8" y2="15.8" />
        <line x1="22" y1="17" x2="25" y2="15" />
        <line x1="21.2" y1="15.8" x2="24.2" y2="13.8" />
      </g>
    </svg>
  );
}

const LANG_OPTIONS = [
  { code: 'vi', label: 'VN', title: 'Tiếng Việt', Flag: FlagVN },
  { code: 'en', label: 'EN', title: 'English', Flag: FlagUS },
  { code: 'ko', label: 'KR', title: '한국어', Flag: FlagKR },
];

export function LanguageSwitcher({ compact = false, dark = false, langs = ['vi', 'en', 'ko'] }) {
  const { lang, setLang } = useI18n();
  const options = LANG_OPTIONS.filter((o) => langs.includes(o.code));

  return (
    <div
      className={`inline-flex items-center gap-1 rounded-lg p-1 ${
        dark ? 'bg-slate-800/90 border border-slate-700' : 'bg-slate-100 border border-slate-200'
      }`}
      role="group"
      aria-label="Language switcher"
    >
      {options.map(({ code, label, title, Flag }) => {
        const active = lang === code;
        return (
          <button
            key={code}
            type="button"
            onClick={() => setLang(code)}
            title={title}
            className={`inline-flex items-center justify-center gap-1 rounded-md transition cursor-pointer ${
              compact ? 'p-1' : 'px-1.5 py-1 text-[11px] font-bold'
            } ${
              active
                ? 'bg-blue-600 text-white shadow-xs ring-1 ring-blue-400/60'
                : dark
                ? 'text-slate-300 hover:bg-slate-700'
                : 'text-slate-600 hover:bg-white'
            }`}
          >
            <Flag className="w-5 h-3.5 rounded-[2px] shadow-2xs shrink-0" />
            {!compact && <span>{label}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Compact segmented VN | KR switcher for Row 1 header */
export function HeaderLangSwitch({ langs = ['vi', 'ko'] }) {
  const { lang, setLang } = useI18n();
  const options = LANG_OPTIONS.filter((o) => langs.includes(o.code));

  return (
    <div
      className="inline-flex rounded-[4px] border border-[#3b5bdb] overflow-hidden shrink-0"
      role="group"
      aria-label="Language switcher"
    >
      {options.map(({ code, label, title, Flag }) => {
        const active = lang === code;
        return (
          <button
            key={code}
            type="button"
            onClick={() => setLang(code)}
            title={title}
            className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold transition cursor-pointer ${
              active
                ? 'bg-[#3b5bdb] text-white'
                : 'bg-white text-[#3b5bdb] hover:bg-blue-50'
            }`}
          >
            <Flag className="w-3.5 h-2.5 rounded-[1px] shrink-0" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
