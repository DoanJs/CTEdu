# Phase 09.7 – Full Legacy Restore
Áp dụng trên Phase 09.6R. Không áp dụng trực tiếp trên 09.5 V2.
1. Sao lưu Git và Firestore. Giải nén patch vào thư mục gốc CTEdu.
2. `node scripts/phase-09.7-cleanup.cjs`
3. `npm run build` (npm ci nếu chưa có dependencies).
4. `firebase deploy --only functions:saveChild,functions:setChildMembership --project ctedu-3d5fe`
5. Cập nhật frontend, kiểm thử thêm/sửa trẻ, liên kết/thu hồi giáo viên và phụ huynh, điểm danh ngày cũ, dạy thay, tổng hợp.
6. `firebase functions:list --project ctedu-3d5fe` rồi xóa các hàm dư còn tồn tại (không cần xóa lại hàm đã xóa): getChildServiceHistory, getAssignmentDetails, getServiceConfigurations, createServiceConfiguration, getAttendanceMonthV2, saveAttendanceV2, listAttendanceChildrenV2. Dùng firebase functions:delete TÊN_HÀM --region asia-southeast1 --project ctedu-3d5fe.
Không đổi rules/index/secret/env. Nếu chưa deploy rules của 09.6R thì thực hiện theo hướng dẫn 09.6R. Không xóa dữ liệu version hoặc V2; không migration. saveChild merge giữ trường service cũ, setChildMembership ghi lại membership theo schema cũ (bỏ metadata định mức trên membership khi chỉnh liên kết), giữ các collection lịch sử. Dữ liệu V2 không hiện trên UI cũ. Không chạy full build hoặc Firebase live tại môi trường tạo patch.
