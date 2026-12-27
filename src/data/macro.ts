// Số liệu vĩ mô nhập tay. Cập nhật khi Cục Thống kê (NSO), NHNN hoặc Fed công bố kỳ mới.
// Các chuỗi theo tháng là LUỸ KẾ từ đầu năm; một số điểm T7–T10 được đọc từ biểu đồ tham chiếu (xấp xỉ).
export const UPDATED = '27/12/2026';

const MONTHS = ['T7', 'T8', 'T9', 'T10', 'T11'];
const monthly = <K extends string>(keys: K[], rows: number[][]) =>
  MONTHS.map((m, i) => ({ m, ...Object.fromEntries(keys.map((k, j) => [k, rows[j][i]])) } as { m: string } & Record<K, number>));

export const iip = monthly(['iip'], [[11.41, 11.92, 12.32, 12.35, 13.02]]);
export const cpi = monthly(['cpi'], [[4.39, 4.45, 4.52, 4.57, 4.44]]);
export const retail = monthly(['value', 'growth'], [[4530, 5220, 5910, 6618.94, 7340], [13.06, 13.29, 13.38, 13.51, 13.91]]);
// tỷ USD
export const trade = monthly(['export', 'import', 'balance'], [
  [319.53, 374.3, 433.5, 499.1, 564.68],
  [340.05, 394.7, 453.0, 511.1, 572.49],
  [-20.53, -20.5, -19.5, -12.05, -7.81],
]);
export const gdp = [{ m: 'Quý I', gdp: 8.15 }, { m: 'Quý II', gdp: 8.81 }, { m: 'Quý III', gdp: 9.95 }];
// Cận trên biên độ lãi suất quỹ liên bang (%)
export const fed = [
  { m: '09/2025', rate: 4.25 }, { m: '10/2025', rate: 4.0 }, { m: '12/2025', rate: 3.75 },
  { m: '09/2026', rate: 4.0 }, { m: '12/2026', rate: 4.25 },
];

export type Stat = { label: string; value: string; change?: number; bad?: boolean };

export const stats: Record<string, Stat[]> = {
  overview: [
    { label: 'GDP 9 tháng', value: '+9.01%' }, { label: 'IIP 11 tháng', value: '+13.02%' },
    { label: 'Bán lẻ & dịch vụ', value: '+13.91%' }, { label: 'CPI bình quân', value: '+4.44%' },
    { label: 'Cán cân thương mại', value: '-7.81 tỷ USD' }, { label: 'FDI thực hiện', value: '26.80 tỷ USD', change: 13.6 },
    { label: 'Tín dụng (đến 21/12)', value: '+15.5%' }, { label: 'Lãi suất Fed', value: '4.00–4.25%' },
  ],
  rates: [
    { label: 'Tái cấp vốn', value: '4.50%' }, { label: 'Tái chiết khấu', value: '3.00%' },
    { label: 'Cho vay qua đêm (NHNN)', value: '5.00%' },
  ],
  credit: [
    { label: 'Dư nợ đến 21/12/2026', value: '21.49 triệu tỷ đ' },
    { label: 'Tín dụng so cuối 2025', value: '+15.5%' }, { label: 'Huy động vốn so cuối 2025', value: '+15.62%' },
  ],
  gdpShare: [
    { label: 'Dịch vụ', value: '42.97%' }, { label: 'Công nghiệp & xây dựng', value: '38.35%' },
    { label: 'Nông, lâm, thuỷ sản', value: '10.65%' }, { label: 'Thuế SP trừ trợ cấp', value: '8.03%' },
  ],
  iipSector: [
    { label: 'Chế biến, chế tạo', value: '+13.67%' }, { label: 'SX & phân phối điện', value: '+11.63%' },
    { label: 'Cấp nước, xử lý thải', value: '+8.94%' }, { label: 'Khai khoáng', value: '+7.38%' },
  ],
  price: [{ label: 'Chỉ số giá vàng', value: '+32.25%' }, { label: 'Chỉ số giá đô la Mỹ', value: '+0.53%' }],
  retailSector: [
    { label: 'Bán lẻ hàng hoá', value: '+13.23%' }, { label: 'Lưu trú, ăn uống', value: '+17.31%' },
    { label: 'Du lịch lữ hành', value: '+18.52%' }, { label: 'Dịch vụ khác', value: '+14.19%' },
  ],
  invest: [
    { label: 'FDI đăng ký', value: '58.11 tỷ USD', change: 72.5 }, { label: 'FDI thực hiện', value: '26.80 tỷ USD', change: 13.6 },
    { label: 'Vốn NSNN trung ương', value: '130,171.57 tỷ đ', change: 4.81 },
    { label: 'Vốn NSNN địa phương', value: '783,534.83 tỷ đ', change: 23.06 },
  ],
  business: [
    { label: 'Đăng ký mới', value: '172,713', change: -2.97 },
    { label: 'Quay lại hoạt động', value: '88,829', change: -8.99 },
    { label: 'Tạm ngừng kinh doanh', value: '93,216', change: -15.32, bad: true },
    { label: 'Giải thể', value: '62,519', change: 102.73, bad: true },
  ],
  tourism: [
    { label: 'Châu Á', value: '16,098,880', change: 6.65 }, { label: 'Châu Âu', value: '3,569,207', change: 45.29 },
    { label: 'Châu Mỹ', value: '1,153,597', change: 16.09 }, { label: 'Châu Úc', value: '666,235', change: 21.17 },
    { label: 'Châu Phi', value: '66,916', change: 30.63 },
  ],
  transport: [
    { label: 'Đường bộ', value: '6,038,748', change: 17.54 }, { label: 'Đường thuỷ nội địa', value: '426,643', change: 12.35 },
    { label: 'Hàng không', value: '55,279', change: 5.42 }, { label: 'Đường sắt', value: '46,863', change: 26.72 },
    { label: 'Đường biển', value: '11,117', change: 4.18 },
  ],
  population: [
    { label: 'Dân số trung bình 2025', value: '102.3 triệu', change: 0.99 },
    { label: 'Tỷ lệ dân thành thị 2025', value: '38.6%' }, { label: 'Tổng tỷ suất sinh 2025', value: '1.93 con' },
  ],
  labor: [
    { label: 'Lực lượng lao động (Q3)', value: '54.1 triệu' }, { label: 'Lao động có việc làm (Q3)', value: '53.0 triệu' },
    { label: 'Thất nghiệp độ tuổi LĐ (Q3)', value: '2.22%' }, { label: 'Thất nghiệp 15–24 tuổi (Q3)', value: '9.07%' },
    { label: 'Thiếu việc làm (9 tháng)', value: '1.53%' }, { label: 'Thu nhập bình quân/tháng (Q3)', value: '9.2 triệu đ', change: 9.9 },
  ],
};
