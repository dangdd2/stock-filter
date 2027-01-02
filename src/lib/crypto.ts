export type CryptoCoin = {
  id: string; symbol: string; name: string; image: string;
  price: number; cap: number; volume: number;
  h1: number | null; h24: number | null; d7: number | null;
  spark: number[];
};
export type CryptoData = {
  coins: CryptoCoin[];
  total: { cap: number; pct: number; btc: number; eth: number } | null;
  mood: number | null;
};
