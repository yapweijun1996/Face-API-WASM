/**
 * i18n.js — UI dictionary keyed by the English source text.
 * Columns: 中文, Bahasa Melayu, Tiếng Việt, 日本語, 한국어.
 * Keys containing {0}, {1} match dynamic messages.
 */
(function (root) {
    'use strict';

    const LANGUAGES = [['en', 'English'], ['zh', '中文'], ['ms', 'Bahasa Melayu'], ['vi', 'Tiếng Việt'], ['ja', '日本語'], ['ko', '한국어']];
    const COLUMNS = ['zh', 'ms', 'vi', 'ja', 'ko'];

    const RAW = `
Home|首页|Laman Utama|Trang chủ|ホーム|홈
Language|语言|Bahasa|Ngôn ngữ|言語|언어
Light|浅色|Cerah|Sáng|ライト|라이트
Dark|深色|Gelap|Tối|ダーク|다크
Check updates|检查更新|Semak kemas kini|Kiểm tra cập nhật|更新を確認|업데이트 확인
Update now|立即更新|Kemas kini sekarang|Cập nhật ngay|今すぐ更新|지금 업데이트
Up to date|已是最新|Versi terkini|Đã mới nhất|最新です|최신 버전
Offline|离线|Luar talian|Ngoại tuyến|オフライン|오프라인
Checking...|检查中...|Menyemak...|Đang kiểm tra...|確認中...|확인 중...
You are offline|你处于离线状态|Anda di luar talian|Bạn đang ngoại tuyến|オフラインです|오프라인 상태입니다
This page has not been saved on this device yet. Connect to the internet and try again.|此页面尚未保存到本设备。请连接网络后重试。|Halaman ini belum disimpan pada peranti ini. Sambung ke internet dan cuba lagi.|Trang này chưa được lưu trên thiết bị. Hãy kết nối mạng rồi thử lại.|このページはまだ端末に保存されていません。インターネットに接続して再試行してください。|이 페이지는 아직 기기에 저장되지 않았습니다. 인터넷에 연결한 후 다시 시도하세요.
Offline - Face Recognition System|离线 - 人脸识别系统|Luar talian - Sistem Pengecaman Wajah|Ngoại tuyến - Hệ thống nhận diện khuôn mặt|オフライン - 顔認識システム|오프라인 - 얼굴 인식 시스템
Face Recognition System|人脸识别系统|Sistem Pengecaman Wajah|Hệ thống nhận diện khuôn mặt|顔認識システム|얼굴 인식 시스템
WASM-powered face detection with modern UI|基于 WASM 的人脸检测，现代化界面|Pengesanan wajah berkuasa WASM dengan antara muka moden|Phát hiện khuôn mặt bằng WASM với giao diện hiện đại|WASM による顔検出とモダンな UI|WASM 기반 얼굴 감지와 최신 UI
Face TMS — Time Management System|Face TMS — 考勤管理系统|Face TMS — Sistem Pengurusan Masa|Face TMS — Hệ thống chấm công|Face TMS — 勤怠管理システム|Face TMS — 근태 관리 시스템
A full offline PWA example: enroll staff faces, clock in/out by face recognition, view attendance records & daily hours, export CSV. English / 中文. Installable on phone, iPad & desktop.|完整的离线 PWA 示例：录入员工人脸、刷脸打卡、查看考勤记录和每日工时、导出 CSV。支持 English / 中文，可安装到手机、iPad 和电脑。|Contoh PWA luar talian penuh: daftar wajah kakitangan, daftar masuk/keluar dengan wajah, lihat rekod kehadiran dan jam harian, eksport CSV. English / 中文. Boleh dipasang pada telefon, iPad dan komputer.|Ví dụ PWA ngoại tuyến hoàn chỉnh: đăng ký khuôn mặt nhân viên, chấm công bằng khuôn mặt, xem bản ghi và giờ làm, xuất CSV. English / 中文. Cài được trên điện thoại, iPad và máy tính.|完全オフライン対応の PWA サンプル：従業員の顔登録、顔認識で出退勤、勤怠記録と勤務時間の確認、CSV 出力。English / 中文。スマホ、iPad、PC にインストール可能。|완전한 오프라인 PWA 예제: 직원 얼굴 등록, 얼굴 인식 출퇴근, 근태 기록과 근무 시간 확인, CSV 내보내기. English / 中文. 휴대폰, iPad, PC에 설치 가능.
Example · PWA|示例 · PWA|Contoh · PWA|Ví dụ · PWA|サンプル · PWA|예제 · PWA
Quick Demo|快速演示|Demo Pantas|Demo nhanh|クイックデモ|빠른 데모
Test face detection with your camera. See the WASM backend in action with real-time face bounding boxes.|用摄像头测试人脸检测，实时显示人脸框。|Uji pengesanan wajah dengan kamera anda dan lihat kotak wajah masa nyata.|Thử phát hiện khuôn mặt bằng camera với khung khuôn mặt theo thời gian thực.|カメラで顔検出を試し、リアルタイムの顔枠を確認できます。|카메라로 얼굴 감지를 시험하고 실시간 얼굴 상자를 확인하세요.
Demo|演示|Demo|Demo|デモ|데모
Face Registration|人脸注册|Pendaftaran Wajah|Đăng ký khuôn mặt|顔登録|얼굴 등록
Register a new user by capturing multiple face samples. Creates a face descriptor profile saved to IndexedDB.|采集多张人脸样本来注册新用户，特征数据保存在 IndexedDB。|Daftar pengguna baharu dengan beberapa sampel wajah. Profil wajah disimpan dalam IndexedDB.|Đăng ký người dùng mới bằng nhiều mẫu khuôn mặt. Hồ sơ được lưu vào IndexedDB.|複数の顔サンプルで新しいユーザーを登録し、特徴量を IndexedDB に保存します。|여러 얼굴 샘플로 새 사용자를 등록하고 특징 정보를 IndexedDB에 저장합니다.
Register|注册|Daftar|Đăng ký|登録|등록
Face Verification|人脸验证|Pengesahan Wajah|Xác minh khuôn mặt|顔認証|얼굴 인증
Verify identity against registered users. Real-time 1:N matching with configurable thresholds.|与已注册用户比对身份。实时 1:N 匹配，阈值可调。|Sahkan identiti berbanding pengguna berdaftar. Padanan 1:N masa nyata dengan ambang boleh laras.|Xác minh danh tính với người dùng đã đăng ký. So khớp 1:N thời gian thực, chỉnh được ngưỡng.|登録ユーザーと照合します。しきい値を調整できるリアルタイム 1:N 照合。|등록된 사용자와 신원을 확인합니다. 임계값 조절이 가능한 실시간 1:N 매칭.
Verify|验证|Sahkan|Xác minh|認証|인증
Image Verification|图片验证|Pengesahan Imej|Xác minh bằng ảnh|画像認証|이미지 인증
Upload a single photo to verify identity against registered users. No camera required.|上传照片与已注册用户比对，无需摄像头。|Muat naik foto untuk disahkan dengan pengguna berdaftar. Kamera tidak diperlukan.|Tải ảnh lên để xác minh với người dùng đã đăng ký. Không cần camera.|写真をアップロードして登録ユーザーと照合。カメラ不要。|사진을 올려 등록된 사용자와 확인합니다. 카메라가 필요 없습니다.
Photo Compare|照片比对|Banding Foto|So sánh ảnh|写真比較|사진 비교
Barcode Scan|条码扫描|Imbas Kod Bar|Quét mã vạch|バーコード読み取り|바코드 스캔
Read Code 128, EAN-13 and QR codes with the camera or from a photo. Test page, in English.|用摄像头或照片读取 Code 128、EAN-13 和二维码。测试页面，仅英文。|Baca kod Code 128, EAN-13 dan QR dengan kamera atau daripada foto. Halaman ujian, dalam bahasa Inggeris.|Đọc mã Code 128, EAN-13 và QR bằng camera hoặc từ ảnh. Trang thử nghiệm, bằng tiếng Anh.|カメラまたは写真から Code 128、EAN-13、QR コードを読み取ります。テストページ（英語）。|카메라나 사진에서 Code 128, EAN-13, QR 코드를 읽습니다. 테스트 페이지(영어).
Add 1 to 100 photos of one person, then check unknown photos one by one. No camera or registration.|添加同一个人的 1 到 100 张照片，再逐张检查其他照片。无需摄像头和注册。|Tambah 1 hingga 100 foto seorang, kemudian semak foto lain satu per satu. Tanpa kamera atau pendaftaran.|Thêm 1 đến 100 ảnh của một người, rồi kiểm tra từng ảnh khác. Không cần camera hay đăng ký.|一人の写真を 1～100 枚追加し、他の写真を 1 枚ずつ確認。カメラも登録も不要。|한 사람의 사진 1~100장을 추가한 뒤 다른 사진을 하나씩 확인합니다. 카메라와 등록이 필요 없습니다.
Upload reference photos instantly and verify with webcam. Perfect for live demos without registration.|即时上传参考照片，用摄像头验证。适合免注册现场演示。|Muat naik foto rujukan dan sahkan dengan kamera web. Sesuai untuk demo tanpa pendaftaran.|Tải ảnh tham chiếu và xác minh bằng webcam. Phù hợp để demo mà không cần đăng ký.|参照写真を追加して Web カメラで認証。登録なしのデモに最適。|기준 사진을 올리고 웹캠으로 확인합니다. 등록 없는 시연에 적합합니다.
Settings|设置|Tetapan|Cài đặt|設定|설정
Configure detection parameters, manage registered users, import/export face databases.|配置检测参数、管理已注册用户、导入导出人脸数据库。|Laraskan parameter, urus pengguna berdaftar, import/eksport pangkalan data wajah.|Cấu hình thông số, quản lý người dùng, nhập/xuất cơ sở dữ liệu khuôn mặt.|検出パラメータの設定、登録ユーザー管理、顔データの入出力。|감지 설정, 등록 사용자 관리, 얼굴 데이터 가져오기/내보내기.
Built with|技术栈：|Dibina dengan|Xây dựng bằng|使用技術：|사용 기술:
FaceAPI Warm-up Demo|FaceAPI 预热演示|Demo Pemanasan FaceAPI|Demo khởi động FaceAPI|FaceAPI ウォームアップデモ|FaceAPI 워밍업 데모
Start camera|启动摄像头|Mulakan kamera|Bật camera|カメラを開始|카메라 시작
Start Camera|启动摄像头|Mulakan Kamera|Bật camera|カメラを開始|카메라 시작
Loading…|加载中…|Memuatkan…|Đang tải…|読み込み中…|불러오는 중…
Initializing...|初始化中...|Memulakan...|Đang khởi tạo...|初期化中...|초기화 중...
Camera Error|摄像头错误|Ralat Kamera|Lỗi camera|カメラエラー|카메라 오류
Unable to access camera.|无法访问摄像头。|Tidak dapat mengakses kamera.|Không truy cập được camera.|カメラにアクセスできません。|카메라에 접근할 수 없습니다.
Close|关闭|Tutup|Đóng|閉じる|닫기
Back to Home|返回首页|Kembali ke Laman Utama|Về trang chủ|ホームに戻る|홈으로 돌아가기
Setting backend…|正在设置运行后端…|Menyediakan enjin…|Đang thiết lập backend…|バックエンドを設定中…|백엔드 설정 중…
Loading models…|正在加载模型…|Memuatkan model…|Đang tải mô hình…|モデルを読み込み中…|모델 불러오는 중…
Warming up model…|正在预热模型…|Memanaskan model…|Đang khởi động mô hình…|モデルを準備中…|모델 준비 중…
Ready ✅ Click "Start Camera"|就绪 ✅ 点击“启动摄像头”|Sedia ✅ Klik "Mulakan Kamera"|Sẵn sàng ✅ Nhấn "Bật camera"|準備完了 ✅ 「カメラを開始」を押してください|준비 완료 ✅ "카메라 시작"을 누르세요
❌ Error: {0}|❌ 错误：{0}|❌ Ralat: {0}|❌ Lỗi: {0}|❌ エラー：{0}|❌ 오류: {0}
Starting camera…|正在启动摄像头…|Memulakan kamera…|Đang bật camera…|カメラを起動中…|카메라 시작 중…
🎥 Detecting faces…|🎥 正在检测人脸…|🎥 Mengesan wajah…|🎥 Đang phát hiện khuôn mặt…|🎥 顔を検出中…|🎥 얼굴 감지 중…
❌ Camera failed|❌ 摄像头启动失败|❌ Kamera gagal|❌ Camera lỗi|❌ カメラ起動失敗|❌ 카메라 실패
🎯 Faces detected: {0}|🎯 检测到人脸：{0}|🎯 Wajah dikesan: {0}|🎯 Số khuôn mặt: {0}|🎯 検出した顔：{0}|🎯 감지된 얼굴: {0}
Face Registration - Modern UI|人脸注册|Pendaftaran Wajah|Đăng ký khuôn mặt|顔登録|얼굴 등록
Storage space is low.|存储空间不足。|Ruang storan rendah.|Dung lượng lưu trữ sắp hết.|空き容量が少なくなっています。|저장 공간이 부족합니다.
Dismiss|关闭提示|Abaikan|Bỏ qua|閉じる|닫기
User ID|用户 ID|ID Pengguna|ID người dùng|ユーザー ID|사용자 ID
Enter user ID|输入用户 ID|Masukkan ID pengguna|Nhập ID người dùng|ユーザー ID を入力|사용자 ID 입력
Name|姓名|Nama|Tên|名前|이름
Enter your name|输入姓名|Masukkan nama anda|Nhập tên của bạn|名前を入力|이름 입력
Start face registration|开始人脸注册|Mulakan pendaftaran wajah|Bắt đầu đăng ký khuôn mặt|顔登録を開始|얼굴 등록 시작
Start Registration|开始注册|Mulakan Pendaftaran|Bắt đầu đăng ký|登録を開始|등록 시작
Loading models...|正在加载模型...|Memuatkan model...|Đang tải mô hình...|モデルを読み込み中...|모델 불러오는 중...
{0} / {1} captures|已采集 {0} / {1}|{0} / {1} tangkapan|{0} / {1} ảnh|{0} / {1} 枚|{0} / {1}장
Cancel registration|取消注册|Batalkan pendaftaran|Hủy đăng ký|登録を中止|등록 취소
Cancel|取消|Batal|Hủy|キャンセル|취소
Restart capture|重新采集|Mula semula tangkapan|Chụp lại|撮り直す|다시 촬영
Restart|重新开始|Mula Semula|Làm lại|やり直す|다시 시작
Finish early with current captures|用当前样本提前完成|Tamatkan awal dengan tangkapan semasa|Kết thúc sớm với ảnh hiện có|現在の枚数で早めに完了|현재 촬영본으로 일찍 완료
Finish Early|提前完成|Tamat Awal|Kết thúc sớm|早めに完了|일찍 완료
Registration Complete!|注册完成！|Pendaftaran Selesai!|Đăng ký hoàn tất!|登録完了！|등록 완료!
Successfully captured 20 face samples.|已成功采集 20 张人脸样本。|Berjaya menangkap 20 sampel wajah.|Đã chụp thành công 20 mẫu khuôn mặt.|20 枚の顔サンプルを取得しました。|얼굴 샘플 20장을 촬영했습니다.
Successfully captured {0} face samples for {1}.|已为 {1} 成功采集 {0} 张人脸样本。|Berjaya menangkap {0} sampel wajah untuk {1}.|Đã chụp {0} mẫu khuôn mặt cho {1}.|{1} の顔サンプルを {0} 枚取得しました。|{1}님의 얼굴 샘플 {0}장을 촬영했습니다.
Download registration data as JSON|下载注册数据（JSON）|Muat turun data pendaftaran sebagai JSON|Tải dữ liệu đăng ký dạng JSON|登録データを JSON でダウンロード|등록 데이터를 JSON으로 내려받기
Download JSON|下载 JSON|Muat Turun JSON|Tải JSON|JSON をダウンロード|JSON 내려받기
Register another person|注册另一个人|Daftar orang lain|Đăng ký người khác|別の人を登録|다른 사람 등록
Register Another|继续注册|Daftar Lagi|Đăng ký thêm|続けて登録|추가 등록
Error|错误|Ralat|Lỗi|エラー|오류
An error occurred.|发生错误。|Ralat telah berlaku.|Đã xảy ra lỗi.|エラーが発生しました。|오류가 발생했습니다.
Setting up WASM backend...|正在设置 WASM 后端...|Menyediakan enjin WASM...|Đang thiết lập WASM...|WASM を設定中...|WASM 설정 중...
Loading face detection models...|正在加载人脸检测模型...|Memuatkan model pengesanan wajah...|Đang tải mô hình phát hiện khuôn mặt...|顔検出モデルを読み込み中...|얼굴 감지 모델 불러오는 중...
Warming up...|预热中...|Memanaskan...|Đang khởi động...|準備中...|준비 중...
Ready! Enter your info and start.|就绪！填写信息后开始。|Sedia! Masukkan maklumat anda dan mula.|Sẵn sàng! Nhập thông tin rồi bắt đầu.|準備完了！情報を入力して開始してください。|준비 완료! 정보를 입력하고 시작하세요.
Initialization failed|初始化失败|Permulaan gagal|Khởi tạo thất bại|初期化に失敗しました|초기화 실패
Total time: {0}|总用时：{0}|Jumlah masa: {0}|Tổng thời gian: {0}|合計時間：{0}|총 시간: {0}
Face Verification - Modern UI|人脸验证|Pengesahan Wajah|Xác minh khuôn mặt|顔認証|얼굴 인증
Data Source|数据来源|Sumber Data|Nguồn dữ liệu|データソース|데이터 소스
Upload JSON|上传 JSON|Muat Naik JSON|Tải lên JSON|JSON をアップロード|JSON 올리기
Registered Users (|已注册用户 (|Pengguna Berdaftar (|Người dùng đã đăng ký (|登録ユーザー (|등록 사용자 (
Registered Users|已注册用户|Pengguna Berdaftar|Người dùng đã đăng ký|登録ユーザー|등록 사용자
No users loaded. Select a data source above.|尚未载入用户。请在上方选择数据来源。|Tiada pengguna dimuatkan. Pilih sumber data di atas.|Chưa tải người dùng. Hãy chọn nguồn dữ liệu ở trên.|ユーザー未読み込みです。上でデータソースを選んでください。|불러온 사용자가 없습니다. 위에서 데이터 소스를 선택하세요.
Start verification|开始验证|Mulakan pengesahan|Bắt đầu xác minh|認証を開始|인증 시작
Start Verification|开始验证|Mulakan Pengesahan|Bắt đầu xác minh|認証を開始|인증 시작
Select a data source to begin|请先选择数据来源|Pilih sumber data untuk mula|Chọn nguồn dữ liệu để bắt đầu|データソースを選んで開始|데이터 소스를 선택해 시작하세요
Scanning...|扫描中...|Mengimbas...|Đang quét...|スキャン中...|스캔 중...
FPS:|帧率：|FPS:|FPS:|FPS：|FPS:
Match Time:|匹配耗时：|Masa Padanan:|Thời gian so khớp:|照合時間：|매칭 시간:
Matches:|匹配次数：|Padanan:|Số lần khớp:|一致数：|일치 수:
Stop verification|停止验证|Hentikan pengesahan|Dừng xác minh|認証を停止|인증 중지
Stop|停止|Henti|Dừng|停止|중지
Reset verification|重置验证|Set semula pengesahan|Đặt lại xác minh|認証をリセット|인증 초기화
Reset|重置|Set Semula|Đặt lại|リセット|초기화
✓ {0}|✓ {0}|✓ {0}|✓ {0}|✓ {0}|✓ {0}
Confidence: {0}|置信度：{0}|Keyakinan: {0}|Độ tin cậy: {0}|信頼度：{0}|신뢰도: {0}
Unknown|陌生人|Tidak Dikenali|Không xác định|不明|알 수 없음
No match found|没有匹配结果|Tiada padanan|Không tìm thấy kết quả khớp|一致なし|일치 항목 없음
Loading from IndexedDB...|正在从 IndexedDB 读取...|Memuatkan dari IndexedDB...|Đang tải từ IndexedDB...|IndexedDB から読み込み中...|IndexedDB에서 불러오는 중...
Loaded {0} users from IndexedDB|已从 IndexedDB 载入 {0} 位用户|{0} pengguna dimuatkan dari IndexedDB|Đã tải {0} người dùng từ IndexedDB|IndexedDB から {0} 人を読み込みました|IndexedDB에서 사용자 {0}명을 불러왔습니다
Failed to load from IndexedDB: {0}|从 IndexedDB 读取失败：{0}|Gagal memuatkan dari IndexedDB: {0}|Không tải được từ IndexedDB: {0}|IndexedDB の読み込みに失敗：{0}|IndexedDB 불러오기 실패: {0}
Loading JSON file...|正在读取 JSON 文件...|Memuatkan fail JSON...|Đang tải tệp JSON...|JSON ファイルを読み込み中...|JSON 파일 불러오는 중...
Loaded {0} users from JSON|已从 JSON 载入 {0} 位用户|{0} pengguna dimuatkan dari JSON|Đã tải {0} người dùng từ JSON|JSON から {0} 人を読み込みました|JSON에서 사용자 {0}명을 불러왔습니다
Failed to parse JSON: {0}|JSON 解析失败：{0}|Gagal menghurai JSON: {0}|Không phân tích được JSON: {0}|JSON の解析に失敗：{0}|JSON 분석 실패: {0}
Failed to read file: {0}|读取文件失败：{0}|Gagal membaca fail: {0}|Không đọc được tệp: {0}|ファイルの読み込みに失敗：{0}|파일 읽기 실패: {0}
Ready! Load user data to begin.|就绪！请先载入用户数据。|Sedia! Muatkan data pengguna untuk mula.|Sẵn sàng! Hãy tải dữ liệu người dùng.|準備完了！ユーザーデータを読み込んでください。|준비 완료! 사용자 데이터를 불러오세요.
Error: {0}|错误：{0}|Ralat: {0}|Lỗi: {0}|エラー：{0}|오류: {0}
Please load user data first|请先载入用户数据|Sila muatkan data pengguna dahulu|Vui lòng tải dữ liệu người dùng trước|先にユーザーデータを読み込んでください|먼저 사용자 데이터를 불러오세요
Failed to start camera: {0}|摄像头启动失败：{0}|Gagal memulakan kamera: {0}|Không bật được camera: {0}|カメラを起動できません：{0}|카메라 시작 실패: {0}
Image Verification - Face Recognition|图片验证 - 人脸识别|Pengesahan Imej - Pengecaman Wajah|Xác minh ảnh - Nhận diện khuôn mặt|画像認証 - 顔認識|이미지 인증 - 얼굴 인식
Drop images here or click to upload|拖放图片到此处或点击上传|Lepaskan imej di sini atau klik untuk muat naik|Thả ảnh vào đây hoặc nhấn để tải lên|画像をドロップまたはクリックして追加|이미지를 끌어다 놓거나 클릭해 올리세요
Supports multiple JPG, PNG files|支持多个 JPG、PNG 文件|Menyokong banyak fail JPG, PNG|Hỗ trợ nhiều tệp JPG, PNG|複数の JPG、PNG に対応|여러 JPG, PNG 파일 지원
Total:|总数：|Jumlah:|Tổng:|合計：|전체:
Matched:|匹配：|Sepadan:|Khớp:|一致：|일치:
Unknown:|陌生：|Tidak dikenali:|Không xác định:|不明：|알 수 없음:
Upload more images|上传更多图片|Muat naik lagi imej|Tải thêm ảnh|画像を追加|이미지 더 올리기
Upload More|继续上传|Muat Naik Lagi|Tải thêm|追加|더 올리기
Clear all results|清除所有结果|Kosongkan semua keputusan|Xóa tất cả kết quả|すべての結果を消去|모든 결과 지우기
Clear All|全部清除|Kosongkan Semua|Xóa tất cả|すべて消去|모두 지우기
Processing {0} image(s)...|正在处理 {0} 张图片...|Memproses {0} imej...|Đang xử lý {0} ảnh...|{0} 枚を処理中...|이미지 {0}장 처리 중...
No Face|无人脸|Tiada Wajah|Không có mặt|顔なし|얼굴 없음
Face not detected|未检测到人脸|Wajah tidak dikesan|Không phát hiện khuôn mặt|顔を検出できません|얼굴이 감지되지 않음
Processed {0} / {1}|已处理 {0} / {1}|Diproses {0} / {1}|Đã xử lý {0} / {1}|処理済み {0} / {1}|처리됨 {0} / {1}
Upload images to verify.|上传图片进行验证。|Muat naik imej untuk disahkan.|Tải ảnh lên để xác minh.|画像を追加して認証します。|확인할 이미지를 올리세요.
Quick Demo - Ad-hoc Verification|快速演示 - 临时验证|Demo Pantas - Pengesahan Segera|Demo nhanh - Xác minh tức thời|クイックデモ - 即時認証|빠른 데모 - 즉석 인증
Reference Images|参考照片|Imej Rujukan|Ảnh tham chiếu|参照画像|기준 이미지
Upload reference photos to get started|上传参考照片开始使用|Muat naik foto rujukan untuk mula|Tải ảnh tham chiếu để bắt đầu|参照写真を追加して開始|기준 사진을 올려 시작하세요
Live Verification|实时验证|Pengesahan Langsung|Xác minh trực tiếp|ライブ認証|실시간 인증
Upload reference images first|请先上传参考照片|Muat naik imej rujukan dahulu|Hãy tải ảnh tham chiếu trước|先に参照画像を追加してください|먼저 기준 이미지를 올리세요
Waiting for reference images...|等待参考照片...|Menunggu imej rujukan...|Đang chờ ảnh tham chiếu...|参照画像を待っています...|기준 이미지 대기 중...
Stop camera|关闭摄像头|Hentikan kamera|Tắt camera|カメラを停止|카메라 중지
Clear all reference images|清除所有参考照片|Kosongkan semua imej rujukan|Xóa tất cả ảnh tham chiếu|参照画像をすべて消去|기준 이미지 모두 지우기
Ready! Upload reference photos to begin.|就绪！请上传参考照片。|Sedia! Muat naik foto rujukan.|Sẵn sàng! Hãy tải ảnh tham chiếu.|準備完了！参照写真を追加してください。|준비 완료! 기준 사진을 올리세요.
Please wait for models to load...|请等待模型加载完成...|Sila tunggu model dimuatkan...|Vui lòng chờ tải mô hình...|モデルの読み込みをお待ちください...|모델을 불러올 때까지 기다리세요...
Processing: {0}...|处理中：{0}...|Memproses: {0}...|Đang xử lý: {0}...|処理中：{0}...|처리 중: {0}...
✓ {0} face(s) added, {1} failed|✓ 已添加 {0} 张人脸，{1} 张失败|✓ {0} wajah ditambah, {1} gagal|✓ Đã thêm {0} khuôn mặt, {1} lỗi|✓ {0} 件追加、{1} 件失敗|✓ 얼굴 {0}개 추가, {1}개 실패
✓ {0} face(s) added|✓ 已添加 {0} 张人脸|✓ {0} wajah ditambah|✓ Đã thêm {0} khuôn mặt|✓ {0} 件の顔を追加|✓ 얼굴 {0}개 추가
No faces detected in {0} image(s)|{0} 张图片未检测到人脸|Tiada wajah dikesan dalam {0} imej|Không phát hiện khuôn mặt trong {0} ảnh|{0} 枚で顔を検出できません|이미지 {0}장에서 얼굴 없음
Starting camera...|正在启动摄像头...|Memulakan kamera...|Đang bật camera...|カメラを起動中...|카메라 시작 중...
🎥 Scanning...|🎥 扫描中...|🎥 Mengimbas...|🎥 Đang quét...|🎥 スキャン中...|🎥 스캔 중...
Camera error: {0}|摄像头错误：{0}|Ralat kamera: {0}|Lỗi camera: {0}|カメラエラー：{0}|카메라 오류: {0}
Camera stopped.|摄像头已关闭。|Kamera dihentikan.|Đã tắt camera.|カメラを停止しました。|카메라가 중지되었습니다.
Settings - Face Recognition System|设置 - 人脸识别系统|Tetapan - Sistem Pengecaman Wajah|Cài đặt - Hệ thống nhận diện khuôn mặt|設定 - 顔認識システム|설정 - 얼굴 인식 시스템
Detection Parameters|检测参数|Parameter Pengesanan|Thông số phát hiện|検出パラメータ|감지 설정
Configure face detection accuracy and performance|调整人脸检测的精度和性能|Laraskan ketepatan dan prestasi pengesanan|Điều chỉnh độ chính xác và hiệu năng|検出精度と性能を設定します|감지 정확도와 성능 설정
Detector Model|检测模型|Model Pengesan|Mô hình phát hiện|検出モデル|감지 모델
SSD = more accurate; Tiny = faster|SSD 更准；Tiny 更快|SSD = lebih tepat; Tiny = lebih pantas|SSD chính xác hơn; Tiny nhanh hơn|SSD は高精度、Tiny は高速|SSD는 더 정확, Tiny는 더 빠름
Tiny Face (Fast)|Tiny Face（快速）|Tiny Face (Pantas)|Tiny Face (Nhanh)|Tiny Face（高速）|Tiny Face (빠름)
SSD Mobilenet V1 (Accurate)|SSD Mobilenet V1（精准）|SSD Mobilenet V1 (Tepat)|SSD Mobilenet V1 (Chính xác)|SSD Mobilenet V1（高精度）|SSD Mobilenet V1 (정확)
Input Size|输入尺寸|Saiz Input|Kích thước đầu vào|入力サイズ|입력 크기
Larger = more accurate but slower (Tiny only)|越大越准但越慢（仅 Tiny）|Lebih besar = lebih tepat tetapi perlahan (Tiny sahaja)|Lớn hơn thì chính xác hơn nhưng chậm hơn (chỉ Tiny)|大きいほど高精度だが低速（Tiny のみ）|클수록 정확하지만 느림 (Tiny만)
128 (Fastest)|128（最快）|128 (Paling pantas)|128 (Nhanh nhất)|128（最速）|128 (가장 빠름)
320 (Standard)|320（标准）|320 (Standard)|320 (Tiêu chuẩn)|320（標準）|320 (표준)
416 (Better)|416（较好）|416 (Lebih baik)|416 (Tốt hơn)|416（高め）|416 (향상)
512 (High Accuracy)|512（高精度）|512 (Ketepatan tinggi)|512 (Độ chính xác cao)|512（高精度）|512 (고정확도)
608 (Max Accuracy)|608（最高精度）|608 (Ketepatan maksimum)|608 (Chính xác tối đa)|608（最高精度）|608 (최고 정확도)
Score Threshold|检测分数阈值|Ambang Skor|Ngưỡng điểm|スコアしきい値|점수 임계값
Minimum confidence to detect a face|认定为人脸的最低置信度|Keyakinan minimum untuk mengesan wajah|Độ tin cậy tối thiểu để nhận là khuôn mặt|顔と判定する最低信頼度|얼굴로 판단하는 최소 신뢰도
Match Threshold|匹配阈值|Ambang Padanan|Ngưỡng so khớp|照合しきい値|매칭 임계값
Maximum distance for face matching (lower = stricter)|人脸匹配的最大距离（越小越严格）|Jarak maksimum padanan wajah (rendah = lebih ketat)|Khoảng cách tối đa để khớp (thấp hơn = chặt hơn)|照合の最大距離（小さいほど厳格）|매칭 최대 거리 (작을수록 엄격)
Show FPS|显示帧率|Papar FPS|Hiện FPS|FPS を表示|FPS 표시
Display performance info on screen|在屏幕上显示性能信息|Papar maklumat prestasi pada skrin|Hiển thị thông tin hiệu năng|性能情報を画面に表示|화면에 성능 정보 표시
Registration Parameters|注册参数|Parameter Pendaftaran|Thông số đăng ký|登録パラメータ|등록 설정
Configure face registration behavior|设置人脸注册行为|Laraskan cara pendaftaran wajah|Thiết lập cách đăng ký khuôn mặt|顔登録の動作を設定します|얼굴 등록 동작 설정
Max Captures|最大采集数|Tangkapan Maksimum|Số ảnh tối đa|最大取得枚数|최대 촬영 수
Number of face samples to collect|要采集的人脸样本数|Bilangan sampel wajah|Số mẫu khuôn mặt cần lấy|取得する顔サンプル数|수집할 얼굴 샘플 수
Capture Interval|采集间隔|Selang Tangkapan|Khoảng cách chụp|撮影間隔|촬영 간격
Milliseconds between captures|每次采集间隔（毫秒）|Milisaat antara tangkapan|Số mili giây giữa các lần chụp|撮影間のミリ秒|촬영 사이 밀리초
Auto Save Progress|自动保存进度|Simpan Kemajuan Automatik|Tự động lưu tiến trình|進行状況を自動保存|진행 상황 자동 저장
Save registration progress to IndexedDB|将注册进度保存到 IndexedDB|Simpan kemajuan pendaftaran ke IndexedDB|Lưu tiến trình vào IndexedDB|登録の進行状況を IndexedDB に保存|등록 진행 상황을 IndexedDB에 저장
Manage users stored in IndexedDB|管理保存在 IndexedDB 的用户|Urus pengguna dalam IndexedDB|Quản lý người dùng trong IndexedDB|IndexedDB のユーザーを管理|IndexedDB의 사용자 관리
Users|用户|Pengguna|Người dùng|ユーザー|사용자
Descriptors|特征向量|Deskriptor|Đặc trưng|特徴量|특징 벡터
Storage|存储|Storan|Lưu trữ|ストレージ|저장 공간
No registered users|暂无注册用户|Tiada pengguna berdaftar|Chưa có người dùng|登録ユーザーなし|등록된 사용자 없음
Data Management|数据管理|Pengurusan Data|Quản lý dữ liệu|データ管理|데이터 관리
Import, export, or clear face database|导入、导出或清空人脸数据库|Import, eksport atau kosongkan pangkalan data|Nhập, xuất hoặc xóa cơ sở dữ liệu|顔データの入出力や消去|얼굴 데이터 가져오기, 내보내기, 삭제
Export All Users|导出所有用户|Eksport Semua Pengguna|Xuất tất cả người dùng|全ユーザーを書き出す|모든 사용자 내보내기
Import JSON|导入 JSON|Import JSON|Nhập JSON|JSON を読み込む|JSON 가져오기
Clear All Data|清空所有数据|Kosongkan Semua Data|Xóa toàn bộ dữ liệu|全データを消去|모든 데이터 삭제
Save Settings|保存设置|Simpan Tetapan|Lưu cài đặt|設定を保存|설정 저장
Reset to Default|恢复默认|Set Semula ke Lalai|Khôi phục mặc định|初期値に戻す|기본값으로 복원
Confirm Action|确认操作|Sahkan Tindakan|Xác nhận thao tác|操作の確認|작업 확인
Are you sure you want to proceed?|确定要继续吗？|Adakah anda pasti mahu teruskan?|Bạn có chắc muốn tiếp tục?|続行してもよろしいですか？|계속하시겠습니까?
Confirm|确认|Sahkan|Xác nhận|確認|확인
Settings saved successfully!|设置已保存！|Tetapan berjaya disimpan!|Đã lưu cài đặt!|設定を保存しました！|설정이 저장되었습니다!
Settings reset to default|已恢复默认设置|Tetapan dikembalikan ke lalai|Đã khôi phục mặc định|初期値に戻しました|기본값으로 복원했습니다
User "{0}" deleted|用户“{0}”已删除|Pengguna "{0}" dipadam|Đã xóa người dùng "{0}"|ユーザー「{0}」を削除しました|사용자 "{0}" 삭제됨
Failed to delete user: {0}|删除用户失败：{0}|Gagal memadam pengguna: {0}|Không xóa được người dùng: {0}|削除に失敗：{0}|사용자 삭제 실패: {0}
Database exported successfully!|数据库导出成功！|Pangkalan data berjaya dieksport!|Xuất dữ liệu thành công!|データを書き出しました！|데이터를 내보냈습니다!
Export failed: {0}|导出失败：{0}|Eksport gagal: {0}|Xuất thất bại: {0}|書き出しに失敗：{0}|내보내기 실패: {0}
User not found|找不到用户|Pengguna tidak ditemui|Không tìm thấy người dùng|ユーザーが見つかりません|사용자를 찾을 수 없습니다
User "{0}" exported|用户“{0}”已导出|Pengguna "{0}" dieksport|Đã xuất người dùng "{0}"|ユーザー「{0}」を書き出しました|사용자 "{0}" 내보냄
Imported {0} users successfully!|成功导入 {0} 位用户！|{0} pengguna berjaya diimport!|Đã nhập {0} người dùng!|{0} 人を読み込みました！|사용자 {0}명을 가져왔습니다!
Import failed: {0}|导入失败：{0}|Import gagal: {0}|Nhập thất bại: {0}|読み込みに失敗：{0}|가져오기 실패: {0}
All data cleared|所有数据已清空|Semua data dikosongkan|Đã xóa toàn bộ dữ liệu|全データを消去しました|모든 데이터를 삭제했습니다
Failed to clear data: {0}|清空数据失败：{0}|Gagal mengosongkan data: {0}|Không xóa được dữ liệu: {0}|消去に失敗：{0}|데이터 삭제 실패: {0}
Photo Compare - Face Recognition|照片比对 - 人脸识别|Banding Foto - Pengecaman Wajah|So sánh ảnh - Nhận diện khuôn mặt|写真比較 - 顔認識|사진 비교 - 얼굴 인식
Person A|人物 A|Orang A|Người A|人物 A|인물 A
Photos of one person. 3 or more different angles work best.|同一个人的照片。3 张以上不同角度效果最好。|Foto seorang sahaja. 3 atau lebih sudut berbeza paling baik.|Ảnh của một người. Tốt nhất là từ 3 góc khác nhau trở lên.|一人の写真。角度の違う 3 枚以上が最適です。|한 사람의 사진. 서로 다른 각도 3장 이상이 가장 좋습니다.
Add photos of Person A|添加人物 A 的照片|Tambah foto Orang A|Thêm ảnh của người A|人物 A の写真を追加|인물 A 사진 추가
Add more photos|继续添加照片|Tambah lagi foto|Thêm ảnh|写真を追加|사진 더 추가
Click or drop here|点击或拖放到此处|Klik atau lepaskan di sini|Nhấn hoặc thả vào đây|クリックまたはドロップ|클릭하거나 끌어다 놓기
Photos to check|待检查照片|Foto untuk disemak|Ảnh cần kiểm tra|確認する写真|확인할 사진
Each photo is compared with Person A, one by one.|每张照片逐一与人物 A 比对。|Setiap foto dibandingkan dengan Orang A satu per satu.|Từng ảnh được so sánh với người A.|各写真を人物 A と 1 枚ずつ比較します。|각 사진을 인물 A와 하나씩 비교합니다.
Add Person A first|请先添加人物 A|Tambah Orang A dahulu|Hãy thêm người A trước|先に人物 A を追加|먼저 인물 A를 추가하세요
Add photos to check|添加待检查照片|Tambah foto untuk disemak|Thêm ảnh cần kiểm tra|確認する写真を追加|확인할 사진 추가
Check more photos|检查更多照片|Semak lagi foto|Kiểm tra thêm ảnh|さらに確認|사진 더 확인
Show results|筛选结果|Tapis keputusan|Lọc kết quả|結果の絞り込み|결과 필터
All|全部|Semua|Tất cả|すべて|전체
Same|同一人|Sama|Trùng|本人|동일
Unsure|不确定|Tidak pasti|Chưa chắc|不確か|불확실
Not A|非 A|Bukan A|Không phải A|A 以外|A 아님
Skipped|已跳过|Dilangkau|Bỏ qua|スキップ|건너뜀
Score needed for a match|判定匹配所需分数|Skor diperlukan untuk padanan|Điểm cần để khớp|一致に必要なスコア|일치에 필요한 점수
Match needs|匹配需达|Padanan perlu|Cần đạt|一致条件|일치 기준
Longer bar = more alike. Amber zone = unsure, check it yourself.|条越长越像。黄色区域表示不确定，请人工确认。|Bar lebih panjang = lebih serupa. Zon kuning = tidak pasti, semak sendiri.|Thanh càng dài càng giống. Vùng vàng là chưa chắc, hãy tự kiểm tra.|バーが長いほど似ています。黄色の範囲は不確かなので目で確認してください。|막대가 길수록 비슷합니다. 노란 구간은 불확실하니 직접 확인하세요.
Clear results|清除结果|Kosongkan keputusan|Xóa kết quả|結果を消去|결과 지우기
Start over|全部重来|Mula semula|Làm lại từ đầu|最初から|처음부터
Photos stay in this browser. Nothing is uploaded or saved. The % is a similarity score, not a probability: check "unsure" results yourself, and do not use this page alone to make decisions about a person.|照片只留在本浏览器中，不上传也不保存。百分比是相似度分数，不是概率：“不确定”的结果请人工确认，不要只凭本页面对任何人做决定。|Foto kekal dalam pelayar ini. Tiada apa dimuat naik atau disimpan. % ialah skor kesamaan, bukan kebarangkalian: semak sendiri keputusan "tidak pasti", dan jangan gunakan halaman ini sahaja untuk membuat keputusan tentang seseorang.|Ảnh chỉ nằm trong trình duyệt, không tải lên hay lưu lại. % là điểm tương đồng, không phải xác suất: hãy tự kiểm tra kết quả "chưa chắc" và đừng chỉ dựa vào trang này để quyết định về một người.|写真はこのブラウザ内に留まり、送信も保存もされません。% は類似度スコアであり確率ではありません。「不確か」は自分で確認し、このページだけで人に関する判断をしないでください。|사진은 이 브라우저에만 있으며 업로드하거나 저장하지 않습니다. %는 확률이 아닌 유사도 점수입니다. "불확실" 결과는 직접 확인하고, 이 페이지만으로 사람에 대한 결정을 내리지 마세요.
Photo preview|照片预览|Pratonton foto|Xem ảnh|写真プレビュー|사진 미리보기
Ready|就绪|Sedia|Sẵn sàng|準備完了|준비 완료
Waiting...|等待中...|Menunggu...|Đang chờ...|待機中...|대기 중...
Checking {0} of {1}|正在检查 {0} / {1}|Menyemak {0} daripada {1}|Đang kiểm tra {0} / {1}|{1} 枚中 {0} 枚目を確認中|{1}장 중 {0}번째 확인 중
Could not load models: {0}|无法加载模型：{0}|Tidak dapat memuatkan model: {0}|Không tải được mô hình: {0}|モデルを読み込めません：{0}|모델을 불러올 수 없음: {0}
Enlarge {0}|放大 {0}|Besarkan {0}|Phóng to {0}|{0} を拡大|{0} 확대
Remove {0}|移除 {0}|Buang {0}|Xóa {0}|{0} を削除|{0} 제거
Remove all photos?|要移除所有照片吗？|Buang semua foto?|Xóa tất cả ảnh?|すべての写真を削除しますか？|모든 사진을 제거할까요?
Used|已使用|Digunakan|Đã dùng|使用中|사용됨
Check this|请检查|Semak ini|Cần xem lại|要確認|확인 필요
{0}: unlike the others|{0}：与其他照片差异大|{0}: berbeza daripada yang lain|{0}: khác các ảnh còn lại|{0}：他の写真と異なります|{0}: 다른 사진과 다름
Same person · {0}|同一人 · {0}|Orang sama · {0}|Cùng một người · {0}|本人 · {0}|동일인 · {0}
Unsure · {0}|不确定 · {0}|Tidak pasti · {0}|Chưa chắc · {0}|不確か · {0}|불확실 · {0}
Not Person A · {0}|不是人物 A · {0}|Bukan Orang A · {0}|Không phải người A · {0}|人物 A ではない · {0}|인물 A 아님 · {0}
No face found|未找到人脸|Tiada wajah ditemui|Không tìm thấy khuôn mặt|顔が見つかりません|얼굴을 찾을 수 없음
Add Person A|请添加人物 A|Tambah Orang A|Thêm người A|人物 A を追加|인물 A 추가
No face|无人脸|Tiada wajah|Không có mặt|顔なし|얼굴 없음
2+ faces|多张人脸|2+ wajah|Từ 2 mặt|顔が複数|얼굴 2개 이상
Limit 100|上限 100 张|Had 100|Tối đa 100|上限 100 枚|최대 100장
Not used|未使用|Tidak digunakan|Không dùng|未使用|사용 안 함
Could not read|无法读取|Tidak dapat dibaca|Không đọc được|読み込めません|읽을 수 없음
Face data is not marked as persistent and may be cleared by the browser.|人脸数据未设为持久保存，可能被浏览器清除。|Data wajah tidak ditanda kekal dan mungkin dipadam oleh pelayar.|Dữ liệu khuôn mặt chưa được lưu bền và có thể bị trình duyệt xóa.|顔データは永続化されておらず、ブラウザに削除される可能性があります。|얼굴 데이터가 영구 저장되지 않아 브라우저가 삭제할 수 있습니다.
Storage is full. Please clear some browser storage space and try again.|存储已满。请清理浏览器存储空间后重试。|Storan penuh. Kosongkan ruang pelayar dan cuba lagi.|Bộ nhớ đã đầy. Hãy dọn bớt dung lượng trình duyệt rồi thử lại.|容量がいっぱいです。ブラウザの保存領域を空けて再試行してください。|저장 공간이 가득 찼습니다. 브라우저 저장 공간을 비운 후 다시 시도하세요.
Database is blocked by another tab. Please close other tabs and refresh.|数据库被其他标签页占用。请关闭其他标签页后刷新。|Pangkalan data disekat oleh tab lain. Tutup tab lain dan muat semula.|Cơ sở dữ liệu bị tab khác chiếm. Hãy đóng tab khác rồi tải lại.|別のタブがデータベースを使用中です。他のタブを閉じて再読み込みしてください。|다른 탭이 데이터베이스를 사용 중입니다. 다른 탭을 닫고 새로고침하세요.
Storage operation was interrupted. Please refresh and try again.|存储操作被中断。请刷新后重试。|Operasi storan terganggu. Muat semula dan cuba lagi.|Thao tác lưu trữ bị gián đoạn. Hãy tải lại và thử lại.|保存処理が中断されました。再読み込みして再試行してください。|저장 작업이 중단되었습니다. 새로고침 후 다시 시도하세요.
Failed to access storage: {0}|无法访问存储：{0}|Gagal mengakses storan: {0}|Không truy cập được bộ nhớ: {0}|ストレージにアクセスできません：{0}|저장 공간에 접근할 수 없음: {0}
Choose folder|选择文件夹|Pilih folder|Chọn thư mục|フォルダーを選択|폴더 선택
Click for photos, or drop photos and folders|点击选照片，或拖入照片和文件夹|Klik untuk foto, atau lepaskan foto dan folder|Nhấn để chọn ảnh, hoặc thả ảnh và thư mục|クリックで写真を選択、写真やフォルダーのドロップも可|클릭해 사진 선택 또는 사진과 폴더 끌어놓기
No images found|没有找到图片|Tiada imej ditemui|Không tìm thấy ảnh|画像が見つかりません|이미지를 찾을 수 없습니다
Model|模型|Model|Mô hình|モデル|모델
Recognition model|识别模型|Model pengecaman|Mô hình nhận diện|認識モデル|인식 모델
The first time can take a while. Please wait.|首次加载可能需要一些时间，请稍候。|Kali pertama mungkin mengambil sedikit masa. Sila tunggu.|Lần đầu có thể mất một lúc. Vui lòng chờ.|初回は時間がかかることがあります。お待ちください。|처음에는 시간이 걸릴 수 있습니다. 잠시 기다려 주세요.
The first time downloads about 24 MB. Please wait.|首次使用需下载约 24 MB，请稍候。|Kali pertama memuat turun kira-kira 24 MB. Sila tunggu.|Lần đầu cần tải khoảng 24 MB. Vui lòng chờ.|初回は約 24 MB をダウンロードします。お待ちください。|처음에는 약 24MB를 다운로드합니다. 잠시 기다려 주세요.
Download stopped. Reload to try again.|下载中断，请刷新页面重试。|Muat turun terhenti. Muat semula halaman.|Tải xuống bị dừng. Hãy tải lại trang.|ダウンロードが停止しました。再読み込みしてください。|다운로드가 중단되었습니다. 새로고침하세요.
Blurry photo|照片模糊|Foto kabur|Ảnh bị mờ|ぼやけた写真|흐린 사진
Too dark|光线太暗|Terlalu gelap|Quá tối|暗すぎます|너무 어두움
Blurry and too dark|模糊且太暗|Kabur dan terlalu gelap|Mờ và quá tối|ぼやけていて暗すぎます|흐리고 너무 어두움
Preparing model...|正在准备模型...|Menyediakan model...|Đang chuẩn bị mô hình...|モデルを準備中...|모델 준비 중...
Loading SFace model...|正在加载 SFace 模型...|Memuatkan model SFace...|Đang tải mô hình SFace...|SFace モデルを読み込み中...|SFace 모델 불러오는 중...
Could not load SFace|无法加载 SFace|Tidak dapat memuatkan SFace|Không tải được SFace|SFace を読み込めません|SFace를 불러올 수 없음
SFace is more accurate. It downloads about 24 MB the first time.|SFace 更准确。首次使用需下载约 24 MB。|SFace lebih tepat. Ia memuat turun kira-kira 24 MB pada kali pertama.|SFace chính xác hơn. Lần đầu cần tải khoảng 24 MB.|SFace の方が高精度です。初回は約 24 MB をダウンロードします。|SFace가 더 정확합니다. 처음에는 약 24MB를 다운로드합니다.
Please enter both User ID and Name|请填写用户 ID 和姓名|Sila masukkan ID pengguna dan nama|Vui lòng nhập cả ID người dùng và tên|ユーザー ID と名前の両方を入力してください|사용자 ID와 이름을 모두 입력하세요
Replace this registration?|要替换此注册吗？|Gantikan pendaftaran ini?|Thay thế đăng ký này?|この登録を置き換えますか？|이 등록을 교체할까요?
This ID is already registered to:|此 ID 已注册给：|ID ini sudah didaftarkan kepada:|ID này đã được đăng ký cho:|この ID は次の人が登録済みです：|이 ID는 이미 다음 사람에게 등록되어 있습니다:
If you continue and finish, the saved face data is replaced.|如果继续并完成注册，已保存的人脸数据将被替换。|Jika anda teruskan dan selesaikan, data wajah yang disimpan akan digantikan.|Nếu bạn tiếp tục và hoàn tất, dữ liệu khuôn mặt đã lưu sẽ bị thay thế.|続行して完了すると、保存済みの顔データは置き換えられます。|계속해서 완료하면 저장된 얼굴 데이터가 교체됩니다.
Keep existing|保留原有注册|Kekalkan yang sedia ada|Giữ đăng ký cũ|今の登録を残す|기존 등록 유지
Replace|替换|Gantikan|Thay thế|置き換える|교체
🔄 Restarted! Capturing again...|🔄 已重新开始！正在重新采集...|🔄 Dimulakan semula! Menangkap semula...|🔄 Đã làm lại! Đang chụp lại...|🔄 やり直します！再撮影中...|🔄 다시 시작! 다시 촬영 중...
Nobody is registered yet|还没有人注册|Belum ada sesiapa yang didaftarkan|Chưa có ai được đăng ký|まだ誰も登録されていません|아직 등록된 사람이 없습니다
Register a face|注册人脸|Daftar wajah|Đăng ký khuôn mặt|顔を登録する|얼굴 등록하기
This image could not be opened. Try a JPG or PNG.|无法打开此图片。请改用 JPG 或 PNG。|Imej ini tidak dapat dibuka. Cuba JPG atau PNG.|Không mở được ảnh này. Hãy thử JPG hoặc PNG.|この画像を開けません。JPG か PNG をお試しください。|이 이미지를 열 수 없습니다. JPG 또는 PNG를 사용하세요.
Register a face, or upload a JSON file.|请注册人脸，或上传 JSON 文件。|Daftar wajah, atau muat naik fail JSON.|Hãy đăng ký khuôn mặt hoặc tải lên tệp JSON.|顔を登録するか、JSON ファイルを読み込んでください。|얼굴을 등록하거나 JSON 파일을 업로드하세요.
`;

    const exact = new Map();
    const patterns = [];
    RAW.trim().split('\n').forEach((line) => {
        const [source, ...values] = line.split('|');
        if (!/\{\d\}/.test(source)) {
            exact.set(source, values);
            return;
        }
        const escaped = source.replace(/[.*+?^$()[\]\\]/g, '\\$&').replace(/\{\d\}/g, '(.+?)');
        patterns.push({ regex: new RegExp(`^${escaped}$`), values });
    });

    function translate(text, lang) {
        const column = COLUMNS.indexOf(lang);
        if (column < 0) return text;
        const key = text.replace(/\s+/g, ' ').trim();
        if (!key) return text;
        let result = exact.get(key)?.[column];
        if (result === undefined) {
            for (const { regex, values } of patterns) {
                const match = key.match(regex);
                if (match) {
                    result = values[column].replace(/\{(\d)\}/g, (_, i) => translate(match[Number(i) + 1], lang));
                    break;
                }
            }
        }
        if (result === undefined) return text;
        return text.match(/^\s*/)[0] + result + text.match(/\s*$/)[0];
    }

    /** Saved choice first, then the browser's languages, then English. */
    function pickLang(saved, preferred) {
        const codes = LANGUAGES.map(([code]) => code);
        if (codes.includes(saved)) return saved;
        const found = (preferred || []).map((l) => String(l).slice(0, 2).toLowerCase()).find((l) => codes.includes(l));
        return found || 'en';
    }

    const api = { LANGUAGES, translate, pickLang, entries: { exact, patterns } };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.FaceI18n = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
