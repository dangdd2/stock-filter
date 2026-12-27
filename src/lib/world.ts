export type WorldRow = { code: string; name: string; price: number; change: number; pct: number; spark: number[] };
type Item = [yahoo: string, code: string, name: string];
const stock = (s: string, name: string): Item => [s, s, name];
const fx = (s: string, code: string, name: string): Item => [s, code, name];

export const WORLD = {
  index: { label: 'Chỉ số', items: [['^VIX', 'VIX', 'Biến động S&P 500'], ['^RUT', 'RUT', 'Russell 2000'], ['^GSPC', 'SPX', 'S&P 500'], ['^DJI', 'DJI', 'Dow Jones'], ['^IXIC', 'IXIC', 'NASDAQ Composite'], ['^FTSE', 'UKX', 'FTSE 100'], ['^GDAXI', 'DAX', 'DAX'], ['^FCHI', 'CAC40', 'CAC 40'], ['^KQ11', 'KQ11', 'KOSDAQ'], ['000001.SS', 'SSEC', 'Shanghai Composite'], ['^STI', 'STI', 'Singapore STI'], ['^N225', 'N225', 'Nikkei 225'], ['^HSI', 'HSI', 'Hang Seng'], ['^NSEI', 'NSEI', 'Nifty 50'], ['^JKSE', 'JKSE', 'Jakarta Composite'], ['^SET.BK', 'SET', 'SET Thái Lan']] as Item[] },
  stock: { label: 'Cổ phiếu', items: [stock('VFS', 'VinFast'), stock('GOOGL', 'Alphabet'), stock('AMZN', 'Amazon'), stock('AAPL', 'Apple'), stock('NVDA', 'NVIDIA'), stock('AMD', 'AMD'), stock('TSLA', 'Tesla'), stock('META', 'Meta'), stock('MSFT', 'Microsoft'), stock('NFLX', 'Netflix'), stock('UL', 'Unilever'), stock('MU', 'Micron'), stock('VRT', 'Vertiv'), stock('SMCI', 'Super Micro'), stock('ORCL', 'Oracle'), stock('AVGO', 'Broadcom')] },
  fx: { label: 'Tiền tệ', items: [fx('THB=X', 'USDTHB', 'Baht Thái'), fx('JPY=X', 'USDJPY', 'Yên Nhật'), fx('KRW=X', 'USDKRW', 'Won Hàn'), fx('CNH=X', 'USDCNH', 'Nhân dân tệ'), fx('VND=X', 'USDVND', 'Việt Nam đồng'), fx('RUB=X', 'USDRUB', 'Rúp Nga'), fx('EUR=X', 'USDEUR', 'Euro'), fx('CHF=X', 'USDCHF', 'Franc Thụy Sĩ'), fx('EURUSD=X', 'EURUSD', 'Euro sang đô la')] },
  commodity: { label: 'Hàng hoá', items: [['GC=F', 'GOLD', 'Vàng'], ['SI=F', 'SILVER', 'Bạc'], ['BZ=F', 'BRENT', 'Dầu Brent'], ['CL=F', 'WTI', 'Dầu WTI'], ['NG=F', 'GAS', 'Khí tự nhiên'], ['DX-Y.NYB', 'DXY', 'Chỉ số đô la'], ['HG=F', 'COPPER', 'Đồng'], ['HRC=F', 'HRC', 'Thép cuộn cán nóng Mỹ'], ['MTF=F', 'COAL', 'Than'], ['ZW=F', 'ZW', 'Lúa mì'], ['ZC=F', 'ZC', 'Ngô'], ['ZS=F', 'ZS', 'Đậu tương'], ['ZR=F', 'RICE', 'Gạo thô Mỹ']] as Item[] },
  bond: { label: 'Trái phiếu', items: [['^IRX', 'US03M', 'Lợi suất Mỹ 3 tháng'], ['2YY=F', 'US02Y', 'Lợi suất Mỹ 2 năm (hợp đồng tương lai)'], ['^FVX', 'US05Y', 'Lợi suất Mỹ 5 năm'], ['^TNX', 'US10Y', 'Lợi suất Mỹ 10 năm']] as Item[] },
};
export type WorldGroup = keyof typeof WORLD;
