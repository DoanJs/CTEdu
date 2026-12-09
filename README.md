# CTEdu – Phase 01
Nền tảng tách từ HHEdu bản người dùng cung cấp (có các cập nhật 14.9.x). Không deploy vào Hải Hà.

## Chạy local (Git Bash, Node 22, JDK 21, Firebase CLI)
```bash
npm ci
npm run build
cp client/.env.example client/.env.local
firebase emulators:start --project demo-ctedu
```
Tạo tài khoản email/password trong Emulator UI http://localhost:4000, sao chép UID. Mở terminal khác ở thư mục gốc:
```bash
GCLOUD_PROJECT=demo-ctedu FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 node functions/scripts/bootstrap.cjs YOUR_UID
npm run dev
```
Mở URL Vite in ra. Dữ liệu ban đầu trống; tạo trẻ trong quản trị. Không có dữ liệu khách hàng được sao chép.

## Phạm vi
- Logo gốc Cô Trinh, favicon/PWA, tên app, palette xanh/be, icon điều hướng Lucide, danh sách trẻ 6 cột desktop rộng và 2 cột mobile, phân trang 18/4.
- Kế thừa source nghiệp vụ, rules/indexes, versioning, cart, điểm danh/dạy thay, quyền, audit, realtime. Giữ flag media/parentPortal false như nguồn.
- Firebase emulator độc lập, bỏ env thật và cấu hình FCM Hải Hà; namespace Cloudinary CTEdu.
- Mẫu KH/BC Hải Hà không được mang sang; export bị khóa ở server cho đến khi có mẫu CTEdu. Chỉ bật CTEDU_EXPORT_TEMPLATES_READY=true sau khi cung cấp template_KH.docx và template_BC.docx trong functions/templates và kiểm tra nội dung.
- Mockup gốc trong design-reference. Phase 01 chưa phải UI pixel-perfect: các trang chi tiết, hình minh họa lĩnh vực, trang chấm công, học phí, đánh giá đầu vào sẽ cần các phase riêng. Không thay đổi nghiệp vụ để khớp số liệu minh họa.
- Chưa kiểm chứng build/runtime: môi trường tạo zip không có dependency npm đầy đủ (offline ENOTCACHED). Cần chạy npm ci/build và kiểm thử emulator trước khi merge/deploy.
- Production: tạo Firebase project riêng, cấu hình env và secrets riêng, không dùng tài nguyên Hải Hà. Không deploy trong Phase 01.
