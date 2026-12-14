/**
 * Cau hinh quyen quan tri
 * 
 * Xac dinh danh sach email tam thoi duoc cap quyen quan tri ehubid.
 * Khi van hanh chinh thuc, nen thay bang role/scope trong JWT.
 */

export const ADMIN_CONFIG = {
  // Danh sach email duoc phe duyet quan tri he thong
  authorizedEmails: [
    'quantrivien@ehub.local',
    'admin@ehub.local',
    'vanthu@ehub.local',
    'congchuc@ehub.local',
    'admin@thanhhoa.gov.com'
  ],
  
  // Kiem tra tai khoan co thuoc nhom quan tri tam thoi hay khong
  checkAdminAccess: (email: string): boolean => {
    return ADMIN_CONFIG.authorizedEmails.includes(email.toLowerCase());
  }
};
