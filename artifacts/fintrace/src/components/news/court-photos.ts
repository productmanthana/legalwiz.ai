// Real photographs of each court building, from Wikimedia Commons (free licences that require credit).
// Files live in public/images/news/courts/<key>.jpg. Courts not listed fall back to the generic High Court photo.
const COURT_PHOTO_FILES: Record<string, string> = {
  "supreme-court": "Supreme Court of India - 200705 (edited).jpg",
  karnataka: "High Court of Karnataka, Bangalore MMK.jpg",
  bombay: "Mumbai 03-2016 41 Bombay High Court.jpg",
  madras: "Madras High Court-3-North fort road-chennai-India.jpg",
  allahabad: "Allahabad high court.jpg",
  kerala: "Kerala High Court building 07.jpg",
  calcutta: "Building of Calcutta High Court 05.jpg",
  gujarat: "Gujarat High court.JPG",
  "punjab-haryana": "Capitol High Court.jpg",
  telangana: "High Court of Telangana in Hyderabad.jpg",
  rajasthan: "New Rajasthan High Court Building.jpg",
  "madhya-pradesh": "MP HIGH COURT JABALPUR - panoramio - Gyanendra Singh Chau….jpg",
  "andhra-pradesh": "High Court of Andhra Pradesh, Amaravati (May 2019) 1.jpg",
  patna: "Patna high court1.jpg",
  orissa: "Odisha High Court.JPG",
  gauhati: "Gauhati High Court in Guwahati, Assam 09.jpg",
  jharkhand: "Jharkhand High Court.jpg",
  chhattisgarh: "Bilaspur High Court New 27 Feb 2010.jpg",
  "himachal-pradesh": "High Court of Himachal Pradesh.jpg",
  uttarakhand: "High court of Uttarakhand, Nainital.jpg",
};

export type CourtPhoto = { src: string; credit: string | null };

export function courtPhoto(courtKey: string): CourtPhoto {
  const file = COURT_PHOTO_FILES[courtKey];
  if (!file) return { src: `${import.meta.env.BASE_URL}images/news/high-court.jpg`, credit: null };
  return {
    src: `${import.meta.env.BASE_URL}images/news/courts/${courtKey}.jpg`,
    credit: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replace(/ /g, "_"))}`,
  };
}
