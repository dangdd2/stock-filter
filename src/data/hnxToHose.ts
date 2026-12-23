// Chuyển toàn bộ cổ phiếu niêm yết HNX sang HOSE (Thông tư 139/2025/TT-BTC).
// Nguồn lịch: thông báo VNX/HOSE. Danh sách: 299 mã chốt đến ngày 08/12/2026 (không gồm UPCoM).

/** Phiên giao dịch cuối cùng trên HNX. 24–25/12/2026 tạm ngừng giao dịch. */
export const HNX_LAST_TRADING_DAY = '2026-12-23';
/** Phiên đầu tiên trên HOSE (giá tham chiếu = giá đóng cửa 23/12, biên độ ±7%). */
export const HOSE_FIRST_TRADING_DAY = '2026-12-28';

export const HNX_TO_HOSE_WATCHLIST_ID = 'hnx-to-hose';
export const HNX_TO_HOSE_WATCHLIST_NAME = 'HNX → HOSE';

export const HNX_TO_HOSE_TICKERS: readonly string[] = [
  'ADC', 'ALT', 'AMC', 'AME', 'AMV', 'API', 'APS', 'ARM', 'ATS', 'BAB', 'BAX', 'BBS', 'BCC',
  'BCF', 'BED', 'BKC', 'BNA', 'BPC', 'BTS', 'BTW', 'BVS', 'BXH', 'C69', 'CAG', 'CAN', 'CAP',
  'CAR', 'CCR', 'CDN', 'CEO', 'CET', 'CIA', 'CJC', 'CKV', 'CLH', 'CLM', 'CMC', 'CMS', 'CPC',
  'CSC', 'CST', 'CTB', 'CTP', 'CTT', 'CX8', 'D11', 'DAD', 'DAE', 'DC2', 'DHP', 'DHT', 'DIH',
  'DL1', 'DNC', 'DNP', 'DP3', 'DS3', 'DST', 'DTD', 'DTG', 'DTK', 'DVM', 'DXP', 'EBS', 'ECI',
  'EID', 'EVS', 'FID', 'GDW', 'GIC', 'GKM', 'GLT', 'GMA', 'GMX', 'HAD', 'HAT', 'HBS', 'HCC',
  'HCT', 'HDA', 'HEV', 'HGM', 'HHC', 'HJS', 'HKT', 'HLC', 'HLD', 'HMH', 'HMR', 'HOM', 'HTC',
  'HUT', 'HVT', 'ICG', 'IDC', 'IDJ', 'IDV', 'INC', 'INN', 'IPA', 'ITQ', 'IVS', 'KDM', 'KHS',
  'KKC', 'KMT', 'KSD', 'KSF', 'KST', 'KSV', 'KTS', 'L14', 'L18', 'L40', 'LAS', 'LBE', 'LCD',
  'LDP', 'LHC', 'LIG', 'MAC', 'MAS', 'MBG', 'MBS', 'MCC', 'MCF', 'MCO', 'MDC', 'MED', 'MEL',
  'MIC', 'MKV', 'MST', 'MVB', 'NAG', 'NAP', 'NBC', 'NBP', 'NBW', 'NDN', 'NDX', 'NET', 'NFC',
  'NHC', 'NRC', 'NSH', 'NST', 'NTH', 'NTP', 'NVB', 'OCH', 'ONE', 'PBP', 'PCE', 'PCH', 'PCT',
  'PDB', 'PEN', 'PGN', 'PGS', 'PGT', 'PHN', 'PIA', 'PIC', 'PJC', 'PLC', 'PMB', 'PMC', 'PMP',
  'PMS', 'POT', 'PPE', 'PPP', 'PPS', 'PPT', 'PPY', 'PRC', 'PRE', 'PSC', 'PSD', 'PSE', 'PSI',
  'PSW', 'PTD', 'PTI', 'PTS', 'PTX', 'PV2', 'PVB', 'PVC', 'PVG', 'PVI', 'PVS', 'QHD', 'QST',
  'QTC', 'RCL', 'S55', 'S99', 'SAF', 'SCG', 'SCI', 'SD5', 'SD9', 'SDC', 'SDG', 'SDN', 'SDU',
  'SEB', 'SED', 'SFN', 'SGC', 'SGD', 'SGH', 'SHE', 'SHN', 'SHS', 'SJ1', 'SJE', 'SLS', 'SMN',
  'SMT', 'SPC', 'SRA', 'SSM', 'STC', 'STP', 'SVN', 'SZB', 'TA9', 'TD6', 'TDT', 'TET', 'TFC',
  'THB', 'THD', 'THS', 'THT', 'TIG', 'TJC', 'TKU', 'TMB', 'TMC', 'TMX', 'TNG', 'TOT', 'TPP',
  'TSB', 'TTC', 'TTH', 'TTL', 'TTT', 'TV3', 'TV4', 'TVC', 'TVD', 'TXM', 'UNI', 'V12', 'V21',
  'VBC', 'VC1', 'VC2', 'VC3', 'VC6', 'VC7', 'VC9', 'VCC', 'VCM', 'VCS', 'VDL', 'VE1', 'VE3',
  'VE4', 'VFS', 'VGP', 'VGS', 'VHE', 'VHL', 'VIF', 'VIG', 'VIT', 'VLA', 'VMC', 'VMS', 'VNC',
  'VNF', 'VNR', 'VNT', 'VSA', 'VSM', 'VTC', 'VTH', 'VTJ', 'VTV', 'VTZ', 'WCS', 'WSS', 'X20',
];

export const HNX_TO_HOSE_SET: ReadonlySet<string> = new Set(HNX_TO_HOSE_TICKERS);
