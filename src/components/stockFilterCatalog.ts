import type { FieldKey } from '@/lib/screener';

export const MAIN = ['Thông tin chung', 'Cơ bản', 'Kỹ thuật', 'System'] as const;
export type Main = (typeof MAIN)[number];
export const tabOf = (k: string): Main => k === 'marketCapB' ? MAIN[0] : /^(Điểm|Thay đổi|RS)/.test(k) ? MAIN[3] : k === 'pe' || k === 'eps' || k.includes('|') ? MAIN[1] : MAIN[2];
/** Nhãn trong pop-up → trường có dữ liệu; nhãn không có ở đây sẽ bị làm mờ. */
export const KEYS: Record<string, FieldKey> = {
  'Vốn hoá TT': 'marketCapB', 'Giá hiện tại': 'price', 'Biến động giá 1D': 'changePct', 'Biến động giá 1W': 'change1w',
  'Biến động giá 1M': 'change1m', 'Biến động giá 3M': 'change3m', 'Biến động giá 6M': 'change6m', 'BETA (Lần)': 'beta',
  'Số phiên tăng liên tục': 'consecutiveUp', 'Số phiên giảm liên tục': 'consecutiveDown', 'KLGD 1D': 'volume',
  'KLTB 20D': 'avgVolume20dK', 'KLGD vs KLTB 20D': 'relVolume', 'RSI hiện tại': 'rsi', 'Đường MACD': 'macd',
  'PE|Ngày': 'pe', 'MACD Histogram': 'macdHistogram', 'MFI (14)': 'mfi', 'Stoch %K': 'stochK',
  'Stoch %D': 'stochD', 'BB %B': 'bbPct', 'OBV Trend': 'obvTrend', '% dưới đỉnh 6T': 'distFromHigh', '% trên đáy 6T': 'distFromLow',
};
export const SECTIONS: Record<Main, [string, string][]> = {
  'Thông tin chung': [
    ['Thông tin niêm yết', 'Ngành,Sàn'],
    ['Thông tin sở hữu', 'Vốn điều lệ,Vốn hoá TT,SLCP lưu hành,SLCP freefloat,% Freefloat,% Sở hữu NN,% Room NN còn lại'],
    ['Thông tin giao dịch nhóm NĐT đặc biệt', 'GDNN ròng,GDTD ròng'],
    ['Cổ tức', 'Cổ tức tiền mặt,Cổ tức cổ phiếu'],
  ],
  'Cơ bản': [
    ['Định giá', 'EPS,Tăng trưởng EPS,BVPS,Tăng trưởng BVPS,PE,PB'],
    ['Doanh thu và lợi nhuận', 'Doanh thu thuần,Tăng trưởng DTT,LNST,Tăng trưởng LNST'],
    ['Chỉ tiêu hiệu quả', 'Biên LN ròng,ROE,ROA'],
  ],
  'Kỹ thuật': [
    ['Biến động giá', 'Giá hiện tại,Đỉnh 52W,Đáy 52W,Đỉnh toàn thời gian,Đáy toàn thời gian,Biến động giá 1D,Số phiên tăng liên tục,Số phiên giảm liên tục,Biến động giá 3D,Biến động giá 1W,Biến động giá 2W,Biến động giá 1M,Biến động giá 3M,Biến động giá 6M,Biến động giá 1Y,Biến động giá YTD,BETA (Lần),Mức độ biến động,CAPM'],
    ['Phạm vi giá', 'Phạm vi giá 10D,Giá vs phạm vi 10D,Phạm vi giá 20D,Giá vs phạm vi 20D,Phạm vi giá 50D,Giá vs phạm vi 50D,Phạm vi giá 52W,Giá vs phạm vi 52W,Giá với đỉnh 52W,Giá với đáy 52W,% dưới đỉnh 6T,% trên đáy 6T'],
    ['Khối lượng giao dịch', 'Xu hướng KLGD 10D,Xu hướng KLGD 20D,KLGD 1D,KLTB 3D,KLTB 5D,KLTB 10D,KLTB 20D,KLTB 50D,KLGD 1D vs phiên trước,KLGD vs KLTB 3D,KLGD vs KLTB 5D,KLGD vs KLTB 10D,KLGD vs KLTB 20D,KLGD vs KLTB 50D'],
    ['Giá trị giao dịch', 'Xu hướng GTGD 10D,Xu hướng GTGD 20D,GTGD 1D,GTTB 3D,GTTB 5D,GTTB 10D,GTTB 20D,GTTB 50D,GTGD 1D vs phiên trước,GTGD vs GTTB 3D,GTGD vs GTTB 5D,GTGD vs GTTB 10D,GTGD vs GTTB 20D,GTGD vs GTTB 50D'],
    ['Đường trung bình động (SMA)', 'Giá vs SMA10,Giá vs SMA20,Giá vs SMA50,Giá vs SMA100,Giá vs SMA200,SMA10 vs SMA20,SMA10 vs SMA50,SMA10 vs SMA100,SMA10 vs SMA200,SMA20 vs SMA50,SMA20 vs SMA100,SMA20 vs SMA200,SMA50 vs SMA100,SMA50 vs SMA200,SMA100 vs SMA200'],
    ['Chỉ báo kỹ thuật', 'RSI hiện tại,Đường MACD,Đường MACD vs đường Signal,Giá vs Bollinger Band,MACD Histogram,MFI (14),Stoch %K,Stoch %D,BB %B,OBV Trend'],
    ['Các mẫu hình', 'Vai đầu vai ở đỉnh,Vai đầu vai ở đáy,Hai đỉnh,Hai đáy,Cốc tay cầm'],
  ],
  System: [
    ['Điểm 4M', 'Điểm 4M,Thay đổi điểm 4M gần đây'],
    ['Điểm CANSLIM', 'Điểm CANSLIM,Thay đổi điểm Canslim gần đây'],
    ['Sức mạnh tương đối RS', 'RS-S Cổ phiếu,RS-M Cổ phiếu,RS-L Cổ phiếu,RS Ngành,Thay đổi RS-S cổ phiếu gần đây,Thay đổi RS ngành gần đây'],
    ['Sức mạnh tương đối RRG', 'Trạng thái RRG cổ phiếu hôm nay,Trạng thái RRG ngành hôm nay'],
  ],
};
