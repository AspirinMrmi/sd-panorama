export type StatutoryHoliday = {
  readonly date: string;
  readonly weekday: string;
  readonly cn: string;
  readonly en: string;
};

export type AdjustedWorkday = {
  readonly date: string;
  readonly weekday: string;
  readonly cn: string;
};

/**
 * 2027 年中国法定节假日（依据国办发明电〔2026〕10号，共 29 天）。
 */
export const STATUTORY_HOLIDAYS_2027: readonly StatutoryHoliday[] = [
  { date: "2027-01-01", weekday: "周五", cn: "元旦", en: "New Year Holiday" },
  { date: "2027-01-02", weekday: "周六", cn: "元旦", en: "New Year Holiday" },
  { date: "2027-01-03", weekday: "周日", cn: "元旦", en: "New Year Holiday" },
  { date: "2027-02-05", weekday: "周五", cn: "春节", en: "Spring Festival Holiday" },
  { date: "2027-02-06", weekday: "周六", cn: "春节", en: "Spring Festival Holiday" },
  { date: "2027-02-07", weekday: "周日", cn: "春节", en: "Spring Festival Holiday" },
  { date: "2027-02-08", weekday: "周一", cn: "春节", en: "Spring Festival Holiday" },
  { date: "2027-02-09", weekday: "周二", cn: "春节", en: "Spring Festival Holiday" },
  { date: "2027-02-10", weekday: "周三", cn: "春节", en: "Spring Festival Holiday" },
  { date: "2027-02-11", weekday: "周四", cn: "春节", en: "Spring Festival Holiday" },
  { date: "2027-02-12", weekday: "周五", cn: "春节", en: "Spring Festival Holiday" },
  { date: "2027-02-13", weekday: "周六", cn: "春节", en: "Spring Festival Holiday" },
  { date: "2027-04-03", weekday: "周六", cn: "清明节", en: "Qingming Holiday" },
  { date: "2027-04-04", weekday: "周日", cn: "清明节", en: "Qingming Holiday" },
  { date: "2027-04-05", weekday: "周一", cn: "清明节", en: "Qingming Holiday" },
  { date: "2027-05-01", weekday: "周六", cn: "劳动节", en: "Labor Day Holiday" },
  { date: "2027-05-02", weekday: "周日", cn: "劳动节", en: "Labor Day Holiday" },
  { date: "2027-05-03", weekday: "周一", cn: "劳动节", en: "Labor Day Holiday" },
  { date: "2027-05-04", weekday: "周二", cn: "劳动节", en: "Labor Day Holiday" },
  { date: "2027-05-05", weekday: "周三", cn: "劳动节", en: "Labor Day Holiday" },
  { date: "2027-06-09", weekday: "周三", cn: "端午节", en: "Dragon Boat Holiday" },
  { date: "2027-09-15", weekday: "周三", cn: "中秋节", en: "Mid-Autumn Holiday" },
  { date: "2027-10-01", weekday: "周五", cn: "国庆节", en: "National Day Holiday" },
  { date: "2027-10-02", weekday: "周六", cn: "国庆节", en: "National Day Holiday" },
  { date: "2027-10-03", weekday: "周日", cn: "国庆节", en: "National Day Holiday" },
  { date: "2027-10-04", weekday: "周一", cn: "国庆节", en: "National Day Holiday" },
  { date: "2027-10-05", weekday: "周二", cn: "国庆节", en: "National Day Holiday" },
  { date: "2027-10-06", weekday: "周三", cn: "国庆节", en: "National Day Holiday" },
  { date: "2027-10-07", weekday: "周四", cn: "国庆节", en: "National Day Holiday" },
] as const;

/**
 * 2027 年调休上班日（共 5 天，仅作排期参考，不标为 Holiday）。
 */
export const ADJUSTED_WORKDAYS_2027: readonly AdjustedWorkday[] = [
  { date: "2027-01-31", weekday: "周日", cn: "春节调休上班" },
  { date: "2027-02-14", weekday: "周日", cn: "春节调休上班" },
  { date: "2027-05-08", weekday: "周六", cn: "劳动节调休上班" },
  { date: "2027-09-26", weekday: "周日", cn: "国庆节调休上班" },
  { date: "2027-10-09", weekday: "周六", cn: "国庆节调休上班" },
] as const;
