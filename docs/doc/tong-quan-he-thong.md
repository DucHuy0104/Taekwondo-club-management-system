# Tài liệu yêu cầu nghiệp vụ – Hệ thống quản lý CLB võ thuật Taekwondo

Chúng tôi (đại diện Câu lạc bộ Taekwondo) yêu cầu phát triển một hệ thống phần mềm quản lý toàn diện nhằm tự động hóa hầu hết các nghiệp vụ thường ngày, tăng hiệu quả vận hành và nâng cao trải nghiệm cho huấn luyện viên, học sinh và phụ huynh. Hệ thống cần đáp ứng các mục tiêu chính như: quản lý đầy đủ thông tin học sinh – bao gồm cấp đai, điểm danh và thanh toán học phí – theo dõi tiến trình lên cấp, hỗ trợ đăng ký học trực tuyến và giữ chân học sinh qua tính năng tự động nhắc nhở thanh toán/điểm danh, đồng thời cung cấp báo cáo doanh thu, kết quả kiểm tra và tiến độ phát triển. Toàn bộ phạm vi yêu cầu được liệt kê dưới đây, theo tiêu chí “bắt buộc (must-have)”, “nên có (should-have)” và “tùy chọn (nice-to-have)”.

## Vai trò và phân quyền người dùng 
- **Chủ CLB/Quản lý hệ thống (Admin):** Toàn quyền thêm/sửa/xóa mọi dữ liệu, thiết lập cấu hình hệ thống, phân quyền, duyệt tài khoản huấn luyện viên và học sinh, và xem toàn bộ báo cáo. Bắt buộc: có thể tạo tài khoản với rôles như Huấn luyện viên, Kế toán, Lễ tân, Phụ huynh, Học sinh. Ví dụ, Admin có thể gán “Quản lý tài chính” cho kế toán chỉ xem báo cáo thu chi mà không sửa thông tin cá nhân học sinh.  
- **Huấn luyện viên (Instructor):** Quản lý danh sách học sinh của lớp mình, điểm danh, ghi chú luyện tập, nhập kết quả thi lên đai, nhận thông báo từ CLB, và trò chuyện với học sinh – phụ huynh. HLV chỉ được phép quản lý thông tin liên quan đến lớp và học sinh mà mình được phân công.  
- **Quản lý học vụ / Lễ tân:** Tiếp nhận đăng ký học viên, nhập thông tin đăng ký, hỗ trợ thu học phí tại quầy, xem báo cáo doanh thu sơ bộ. Phân quyền: chỉ được truy cập module học viên, lớp học, tài chính (không được sửa thông tin huấn luyện viên).  
- **Kế toán:** Theo dõi công nợ, tạo – gửi hóa đơn và biên nhận thu tiền, xem báo cáo thu chi – doanh thu. Không có quyền chỉnh sửa hồ sơ cá nhân học sinh.  
- **Phụ huynh (Parents):** (Đối với học sinh vị thành niên) có thể đăng nhập qua cổng riêng để xem lịch học của con, tiến độ học tập (bài tập về nhà, cấp đai tiếp theo), lịch sử thanh toán và nhận thông báo của CLB. Cần có tính năng gia đình (family account) để cha mẹ/chị em cùng quản lý trên một tài khoản chung.  
- **Học sinh:** (Trên 16 tuổi) có thể xem lớp đã đăng ký, lịch thi đai, thanh toán học phí, tải tài liệu luyện tập. Học sinh vị thành niên sử dụng tài khoản của phụ huynh kèm phân quyền hạn chế.  
- **Vai trò khác (nếu cần):** Ví dụ Ban giám khảo kỳ thi đai có thể chỉ xem danh sách thí sinh và cập nhật kết quả mà không truy cập phần khác.  

Hệ thống phải hỗ trợ **phân quyền cấp chi tiết**, cho phép Admin định nghĩa ai được phép xem/sửa module nào. Phân quyền cần linh động – ví dụ cho phép hạn chế: “Huấn luyện viên A chỉ được truy cập lớp thanh thiếu niên” hay “Kế toán chỉ xem module Tài chính”.

## Quản lý hồ sơ võ sinh và đăng ký học 
*Hình ảnh minh họa một buổi tập tại CLB với huấn luyện viên và các võ sinh.* Hệ thống cần quản lý **Hồ sơ Võ sinh** đầy đủ: họ tên, ngày tháng năm sinh, giới tính, nơi sinh hoạt, thông tin liên hệ (đặc biệt số điện thoại phụ huynh đối với trẻ em), tình trạng sức khỏe (nếu cần), và ảnh/CMND. Trong hồ sơ phải ghi rõ **đai hiện tại** của học sinh, cấp đai đã qua và lịch sử nâng cấp. Mỗi hồ sơ học viên sẽ tập trung đầy đủ thông tin quan trọng ở một nơi duy nhất: đai hiện tại, tiến trình thi, điểm danh, ghi chú huấn luyện và lịch sử thanh toán. Việc này giúp huấn luyện viên và quản lý nắm được toàn bộ quá trình rèn luyện của học sinh. 

- **Đăng ký học trực tiếp và trực tuyến:** Học viên mới hoặc thử khóa (trial) có thể đăng ký học qua cổng thông tin web/app của CLB. Chúng tôi yêu cầu hệ thống có **trang đăng ký trực tuyến (trang landing page)** thương hiệu của CLB để phụ huynh/bạn trẻ tự điền thông tin và chọn gói học. Sau khi đăng ký, hệ thống tự động tạo tài khoản tạm cho học viên (hoặc gửi email xác nhận hướng dẫn tạo tài khoản), đồng thời chuyển thông tin sang bộ phận lễ tân để duyệt và liên hệ xác nhận. Thông tin đăng ký bao gồm lớp học mong muốn (như lớp năng khiếu, lớp thiếu nhi, lớp người lớn theo cấp đai hoặc độ tuổi) và gói học (số buổi, thời hạn). Hệ thống cho phép tạo **gói học linh hoạt** (ví dụ: gói 1 tháng, 3 tháng, học không giới hạn hoặc gia đình) kèm mức giá tương ứng. Theo khuyến nghị của phần mềm chuyên ngành, hệ thống nên tích hợp **theo dõi đăng ký thử** (trial) tự động: sau khi học viên đăng ký tập thử, phần mềm tự gửi email/SMS nhắc lịch tập và follow-up nếu chưa nhập học chính thức. Nếu lớp học đầy, hệ thống lưu danh sách chờ (waiting list) và tự nhắc khi có chỗ trống.

- **Quản lý lớp học và ca học:** Hệ thống cho phép định nghĩa “Lớp học” với các tham số: tên lớp, cấp đai hoặc độ tuổi, huấn luyện viên đứng lớp, lịch học cố định (thời gian trong tuần), sức chứa tối đa. Mỗi lớp có thể có nhiều ca (buổi) học khác nhau. Chúng tôi yêu cầu bảng điều khiển (timetable) có thể **hẹn lịch và quản lý ca học** theo màu sắc (vd: thể thức đối luyện, quyền thuật, v.v.). Hệ thống cần cho phép cấp phát huấn luyện viên vào ca cụ thể và thông báo cho từng HLV. Ví dụ: phân công HLV A dạy Lớp nhi đồng thứ 3 hàng tuần, HLV B dạy lớp thanh thiếu niên… Sau khi thiết lập, phần mềm tự động gửi thông báo khi có thay đổi lịch hoặc tin nhắn cập nhật đến HLV và học viên (qua ứng dụng hoặc SMS/Zalo). 

- **Điểm danh, bảo lưu và nghỉ học:** Trước hoặc sau mỗi buổi học, hệ thống phải hỗ trợ điểm danh học sinh (qua app, máy tính bảng hoặc mã QR). HLV hoặc lễ tân tick vào danh sách những học sinh có mặt. Tính năng điểm danh cần đi kèm cảnh báo nếu học sinh vắng nhiều (ví dụ nghỉ 3 buổi liên tiếp). Theo đề xuất của MyStudio, hệ thống nên tự động theo dõi điểm danh và gửi cảnh báo (email/SMS) cho phụ huynh nếu học sinh vắng trên ngưỡng quy định. Đối với học sinh tạm dừng học hoặc bảo lưu (ví dụ đi thi xa nhà), hệ thống phải cho phép ghi nhận trạng thái “bảo lưu tư cách” để tạm ngưng tính học phí, sau đó có thể kích hoạt quay lại. Nếu học sinh chính thức nghỉ học (buộc xóa tư cách), hồ sơ vẫn được lưu trong lịch sử (không xóa).

**Tiêu chí nghiệm thu (một số ví dụ):**  
- Hệ thống cho phép thêm/bỏ sửa hồ sơ học sinh và lưu trữ đầy đủ thông tin cá nhân, có thể truy vấn theo tên/lớp.  
- Học viên đăng ký trực tuyến xuất hiện tự động trong hệ thống, lễ tân có thể duyệt và gán lớp.  
- HLV có thể điểm danh qua giao diện, và hệ thống lưu kết quả điểm danh chính xác với thời gian. Kiểm thử: chọn vài học sinh, khai báo điểm danh, xem lại báo cáo điểm danh.  
- Khi học sinh nghỉ 3 buổi liên tiếp, hệ thống tự gửi email/SMS nhắc phụ huynh (kiểm thử: khai báo vắng theo hồ sơ giả lập, xem log gửi tin nhắn).  

## Quản lý tài chính (Học phí, Gói học, Hóa đơn, Công nợ) 
- **Học phí định kỳ & Gói học:** Hệ thống phải theo dõi việc thu học phí hàng tháng hoặc theo gói (thanh toán một lần theo quý/năm tùy CLB). Mỗi học sinh (hoặc tài khoản gia đình) được gán một gói học với giá và chu kỳ thanh toán cố định. Hệ thống tự tính số tiền phải trả, ghi nhận công nợ nếu chưa thu đủ. Cho phép thiết lập các chính sách giảm giá (miễn giảm) như giảm giá gia đình (cho anh/chị em), khuyến mãi (trong dịp tết, mùa tuyển sinh). Các mức giảm giá, voucher nhập học… có thể tạo trong hệ thống. Đặc biệt, có thể áp dụng “gia đình chung tài khoản” (family account) để cha mẹ trả một lần cho cả nhà. 

- **Thanh toán và hóa đơn:** Hỗ trợ cả hình thức thanh toán **offline** (tiền mặt, chuyển khoản ngân hàng) lẫn **online**. Phần mềm tích hợp cổng thanh toán (Ví điện tử MoMo, ZaloPay, thẻ ngân hàng) để khách tự thanh toán và đối chiếu tự động. Mỗi lần thu phí, hệ thống sinh hóa đơn điện tử (hoặc phiếu thu) và gửi về email học sinh/phụ huynh. Đối với kiểm tra đai, hệ thống có thể tự động thêm “phí thi đai” là một khoản một lần (one-off fee) ngoài học phí thường kỳ. Tính năng quan trọng là **tự động thu phí định kỳ (recurring billing)**: khi đến hạn, hệ thống tự động lấy số dư tài khoản ngân hàng (nếu học viên đăng ký thanh toán tự động) hoặc gửi thông báo nhắc nộp tiền. Nếu thanh toán thất bại (tài khoản không đủ tiền, thẻ hết hạn), hệ thống tự động gửi email/SMS nhắc nộp và đánh dấu công nợ chờ thu. 

- **Quản lý công nợ:** Hệ thống cần theo dõi chi tiết công nợ của từng học sinh: tổng nợ, đã trả, còn thiếu. Khi học sinh có công nợ quá hạn, phần mềm gửi cảnh báo định kỳ cho phụ huynh và yêu cầu giải quyết trước khi đóng tài khoản. Báo cáo phải hiển thị công nợ tổng hợp và chi tiết (báo cáo khách hàng nợ phí tháng, nợ phí thi đai, v.v.). 

- **Báo cáo doanh thu:** Hệ thống tạo các báo cáo tài chính theo nhiều cấp: tổng doanh thu theo tháng/quý, doanh thu theo lớp/HLV, tổng số học viên đã đóng học phí trong kỳ, tỷ lệ thanh toán thành công. Bảng điều khiển (dashboard) hiển thị nhanh doanh thu thực tế vs mục tiêu. Ví dụ, cần biểu đồ doanh thu hàng tháng, báo cáo thu/chi, và thống kê số lượng học sinh nợ. **Tiêu chí nghiệm thu:** Sau mỗi mùa thu, chạy báo cáo tổng doanh thu và đối chiếu với sổ sách hiện tại; đơn vị test sẽ kiểm tra dữ liệu trên hệ thống khớp với báo cáo excel thủ công.  

*(Tham khảo: hệ thống quản lý võ thuật chuyên nghiệp yêu cầu “tự động hóa thanh toán và theo dõi thành viên”.)*  

## Hệ thống cấp bậc đai và thi lên đai 
- **Định nghĩa cấp đai:** Cần cấu hình danh sách đai của Taekwondo (ví dụ: trắng, vàng, cam, tím, xanh, đỏ, đen và các cấp con như chấm 10 đến 1, hoặc đẳng đai Đai Đầu, Đai 2…), có thể tùy chỉnh theo quy chuẩn Liên đoàn (WT/ITF). Mỗi đai gán yêu cầu tiêu chí thi (ví dụ mỗi màu đai phải hoàn thành đủ bài quyền, kỹ thuật cấm phá gãy, đối kháng thành thạo, v.v.). Hệ thống lưu trữ đầy đủ chương trình thi cho từng đai. Admin có thể chỉnh sửa hoặc thêm yêu cầu lên đai mới nếu câu lạc bộ tự xây dựng chương trình riêng. 

- **Lịch thi và duyệt hồ sơ:** Chúng tôi muốn hệ thống quản lý lịch thi đai định kỳ (ví dụ mỗi 2-3 tháng tổ chức một kỳ thi). Cho phép tạo sự kiện “Thi lên đai” với ngày, địa điểm, phí thi; học viên đủ điều kiện sẽ được thông báo mời đăng ký. Hệ thống tự động lọc danh sách học viên đủ tiêu chí về thời gian tập luyện/tích lũy kĩ thuật và hiển thị danh sách đề xuất đăng ký thi đai. Ngoài ra, cần quản lý danh sách giám khảo (Master/instructor phụ trách) tham gia kiểm tra. 

- **Cập nhật kết quả:** Sau khi thi, kết quả (đạt/không đạt, thành tích giành giải, xếp hạng nếu có) sẽ được nhập vào hệ thống, cập nhật ngay trên hồ sơ học viên. Hệ thống lưu lại **lịch sử thăng cấp đai** của từng học sinh (đai cũ → đai mới và ngày thăng cấp). Ví dụ, kiểm thử: nhập kết quả thi và kiểm tra xem hồ sơ tự động chuyển đai và lưu lại dòng lịch sử “Thăng đai từ Cam lên Tím – ngày ...”. 

Theo tiêu chí của các giải pháp quản lý võ thuật hiện đại, chức năng theo dõi đai cần đầy đủ: “theo dõi cấp đai và điều kiện thành thạo cho lần thi đai tiếp theo”, nhằm thông báo trước cho học sinh thời điểm sắp lên đai. Đồng thời, huấn luyện viên và ban quản lý có thể xem nhanh tiến độ của mỗi học sinh với từng tiêu chí trong chương trình đai (pattern, đối kháng, quyền).

## Quản lý huấn luyện viên và cơ sở vật chất 
- **Hồ sơ huấn luyện viên:** Tương tự học viên, mỗi HLV có hồ sơ cá nhân ghi rõ cấp đai hiện tại, các chứng chỉ huấn luyện, lịch sử công tác, thông tin liên hệ. Hệ thống lưu lịch sử lịch làm việc (các lớp đã dạy). Chức năng phân quyền đảm bảo HLV chỉ thấy được hồ sơ học viên của lớp mình phụ trách. 
- **Lịch dạy và phân công:** Hệ thống hỗ trợ lập lịch dạy cho từng HLV (kết hợp với lịch lớp). Người quản lý (Admin) có thể kéo thả (drag-and-drop) phân công HLV vào ca học. Tất cả HLV đều nhận được email/SMS thông báo lịch dạy mới hoặc thay đổi. Khi HLV không thể đi dạy (ốm, bận), Admin có thể dễ dàng đổi người khác, hệ thống cập nhật tự động. Giao diện lịch (calendar) hiển thị theo tuần cho từng HLV. Đây là phần của chức năng **Scheduling built for martial arts schools**.  
- **Cơ sở (võ đường, địa điểm):** Nếu CLB có nhiều chi nhánh, hệ thống phải quản lý từng địa điểm – gồm tên võ đường, địa chỉ, phòng ốc, sức chứa, trang thiết bị (mặt sàn, cột chống đòn, gương…) và phụ trách. Hệ thống cho phép quản lý việc sử dụng phòng tập (đặt lịch phòng cho huấn luyện viên tương ứng) và ghi nhận trang thiết bị (đai, dụng cụ bảo hộ). Khi tổ chức sự kiện hay huấn luyện ngoài cơ sở chính, Admin có thể tạo “cơ sở sự kiện” tạm thời để quản lý.  

## Trao đổi trực tuyến và thông báo 
- **Thông báo (Notifications):** Hệ thống cho phép phát thông báo (announcement) từ CLB tới người dùng (HLV, học sinh, phụ huynh) qua nhiều kênh: qua ứng dụng (app), email, SMS, hoặc Zalo (phổ biến tại Việt Nam). Ví dụ, thông báo lịch nghỉ lễ, thay đổi lịch, nhắc đóng học phí. Theo các phần mềm võ thuật chuyên nghiệp, cần có thông báo tự động theo ngữ cảnh (ví dụ: “sắp tới kỳ thi đai” hay “học sinh sắp đạt điều kiện thi đai”).  
- **Chat / Tin nhắn nhóm:** Mỗi lớp học cần có kênh chat nội bộ (trò chuyện nhóm) hoặc diễn đàn lớp để HLV và học sinh/phụ huynh trao đổi. Chúng tôi yêu cầu có hệ thống chat tích hợp, cho phép gửi tin nhắn một chiều (HLV→tất cả học sinh trong lớp) hoặc hai chiều (nhóm lớp, nhóm gia đình). Chức năng này giúp lan truyền nhanh thông tin như bài tập về nhà, kinh nghiệm luyện tập. Theo gợi ý từ Class Manager: “dùng Chats để nhắn tin tới một lớp, toàn câu lạc bộ hoặc một gia đình”.  
- **Tài liệu và phản hồi:** Hệ thống lưu trữ và chia sẻ tài liệu liên quan (video kỹ thuật, giáo án bài quyền, tệp lời dẫn). Phụ huynh/học sinh có thể xem bài tập được giao và gửi báo cáo/feedback (ví dụ ảnh con tập quyền). Ngoài ra cần mẫu khảo sát phản hồi (feedback) để học viên và phụ huynh đánh giá chất lượng dạy học sau mỗi tháng/quý – tổ chức dưới dạng form có trong hệ thống.  
- **Đa kênh (Omni-channel):** Ngoài chat nội bộ, hệ thống cần tích hợp gửi email tự động (Email Server) và SMS Gateway cho các thông báo quan trọng (deadline đóng học phí, nhắc lịch thi, v.v.). Nếu phù hợp, tích hợp Zalo API để gửi tin nhắn tự động đến phụ huynh/học viên qua Zalo (hay sử dụng chatbot Zalo). Bằng các tính năng trên, CLB có thể dễ dàng “giữ chân” học sinh bằng việc nhắc nhở thường xuyên và tăng sự tương tác (phản hồi câu hỏi tức thì). Theo mô tả của MyStudio, phần mềm nên có “tính năng giao tiếp mạnh mẽ (robust communication features)” để duy trì kết nối với gia đình học sinh.  

## Tuyển sinh trực tuyến (Marketing và Quảng bá) 
- **Đăng ký/Khai báo trực tuyến:** Cho phép phụ huynh đăng ký trước trên website (quảng bá lộ trình học tập, chính sách giảm giá). Hệ thống thu thập dữ liệu leads (đăng ký quan tâm) và có công cụ follow-up (gửi email giới thiệu CLB, hướng dẫn đặt lịch tập thử).  
- **Mẫu đăng ký/trial:** Hệ thống cung cấp landing page được brand logo CLB, form lấy thông tin cơ bản. Tính năng mở rộng: tự động gửi email chào mừng và hướng dẫn cho học sinh mới sau khi đăng ký thành công. Với các đăng ký “tập thử”, phần mềm thực hiện theo dõi (automated trial emails) và cập nhật trạng thái học thử.  
- **Chiến dịch (Campaign) tuyển sinh:** Quản lý chiến dịch quảng cáo hoặc email marketing đến danh sách cũ, gắn tag học sinh theo giai đoạn (trước/Tết, hè, khai giảng). Bảng báo cáo cho biết lượng liên hệ mới, tỷ lệ chuyển đổi thành học viên chính thức.  
- **Tích hợp website của CLB:** Có thể kết nối API hoặc widget để khi phụ huynh điền thông tin trên web CLB (hoặc fanpage Facebook), dữ liệu tự động đồng bộ vào hệ thống.  

## Quản lý thiết bị – đồng phục và vật tư 
- **Quản lý bán hàng (Merchandise):** Hệ thống cần theo dõi tồn kho và bán các vật dụng phục vụ tập luyện: dobok (võ phục), đai, bảo hộ (găng tay, bảo vệ đầu, ống chân…), dụng cụ (hộ kĩ thuật, cẩm nang)… Thật hữu ích khi phần mềm có module bán hàng tích hợp (cửa hàng câu lạc bộ): nhân viên có thể lập phiếu xuất kho bán trực tiếp cho học viên, hoặc học viên tự đặt mua online. Theo gợi ý tại Class Manager: “Bán doboks, đai, dụng cụ sparring… trong cửa hàng câu lạc bộ”.  
- **Quản lý kho:** Theo dõi tồn kho từng mặt hàng, tự động cảnh báo khi sắp hết. Mỗi khi học sinh thanh toán học phí có thể chọn một lần mua đai mới (invoice kèm hóa đơn đai). Cho phép nhập khẩu dữ liệu tồn kho ban đầu và nhật ký nhập/xuất kho.  
- **Trang thiết bị võ đường:** Quản lý số lượng thiết bị chung của CLB (mặt sàn, máy đập ảo, ẩu đài,…) để sắp xếp bảo trì, sửa chữa khi cần. Mặc dù không quan trọng bằng các module khác, nhưng lưu thông tin này (đặc biệt với câu lạc bộ lớn) giúp vận hành an toàn.  

## Sự kiện, giải đấu và thành tích 
- **Quản lý sự kiện:** Hệ thống cần module quản lý các sự kiện (event) lớn của CLB: giải nội bộ, buổi biểu diễn, tuyển sinh mùa hè, trại hè, seminar. Cho phép tạo sự kiện với thời gian, địa điểm, nội dung, phí tham gia, đăng ký online và giám sát tiến trình tổ chức. Ví dụ: tạo “Giải vô địch đỏ đai 2026” với form đăng ký, theo dõi tỷ lệ đăng ký.  
- **Giải đấu và thành tích:** Khi học sinh tham gia các giải đấu (nội bộ hoặc quốc gia), hệ thống nên lưu thông tin thành tích: huy chương, thứ hạng, ghi nhận vào hồ sơ. Hệ thống cũng có thể tự động phát hành giấy chứng nhận (certificate) cho các thành tích này. Tính năng đăng ký sự kiện/giải đấu tương tự “camp registration” trong MyStudio.  
- **Thống kê thành tích:** Báo cáo tổng kết thành tích của CLB (số huy chương đạt được theo năm, bảng xếp hạng đội tuyển). Cũng cần có trang Dashboard riêng cho ban huấn luyện xem tổng hợp kết quả thi lên đai và thi đấu của học sinh. 

## Báo cáo và dashboard 
- **Báo cáo cơ bản:** Hệ thống phải cung cấp các báo cáo quản trị như: số học viên hiện có, số học sinh mới/tháng, tỷ lệ duy trì, số lớp đang hoạt động, tổng doanh thu theo kỳ, báo cáo công nợ khách hàng, báo cáo số buổi điểm danh, báo cáo chi phí (nếu cần). Báo cáo đa chiều (cắt theo lớp, HLV, địa điểm) để quản lý nắm rõ hiệu suất từng bộ phận.  
- **Báo cáo chuyên sâu:** Ngoài báo cáo thu chi, cần báo cáo năng suất đào tạo: ví dụ “số học sinh được lên đai trong tháng/quý”, hoặc “tỷ lệ học sinh đậu kỳ thi đai”. Thống kê liên quan đến các chương trình giảm giá, tặng học bổng.  
- **Dashboard:** Một trang tổng quan (BI dashboard) hiển thị biểu đồ trực quan: doanh thu theo thời gian, số đăng ký mới vs mục tiêu, điểm danh tổng thể theo lớp, biểu đồ tăng giảm số học viên so với kỳ trước. Hệ thống nên có phân quyền để lãnh đạo CLB chỉ thấy dashboard tổng hợp, trong khi mỗi HLV chỉ thấy dashboard lớp mình phụ trách.  

*Không có trích dẫn cụ thể, nhưng yêu cầu báo cáo/biểu đồ chuyên nghiệp là chuẩn mực trong các phần mềm quản lý hiện đại.*  

## Bảo mật, sao lưu, nhật ký và quyền riêng tư 
- **Bảo mật dữ liệu:** Hệ thống phải tuân thủ các quy định bảo mật thông tin cá nhân. Kết nối phải mã hóa (HTTPS, SSL), cơ chế đăng nhập an toàn (mật khẩu mạnh, có thể 2FA nếu cần), phân quyền theo vai trò để bảo vệ dữ liệu nội bộ. Dữ liệu y tế hay thông tin cá nhân nhạy cảm (đặc biệt của trẻ em) được lưu trữ bảo mật. Theo thông lệ, thông tin trẻ em (dưới 16 tuổi) cần được bảo vệ đặc biệt, CLB phải tuân thủ quy định hiện hành của Việt Nam về bảo vệ dữ liệu trẻ em (ví dụ Luật An toàn Thông tin Mạng, các quy định về bảo vệ trẻ em trên môi trường mạng).  
- **Quyền riêng tư dữ liệu trẻ em:** Hầu hết học sinh của CLB là vị thành niên, do đó **Thông tin của trẻ em chỉ được lưu trữ/thu thập khi có sự đồng ý của phụ huynh**, theo nguyên tắc tối thiểu. Chúng tôi yêu cầu hệ thống tuân thủ quy trình khi thêm dữ liệu trẻ em: bắt buộc có người giám hộ xét duyệt. Bảo đảm không dùng hình ảnh/tiếng nói của trẻ em cho mục đích bên ngoài CLB.  
- **Sao lưu và khôi phục:** Dữ liệu phải được sao lưu định kỳ (tối thiểu hàng ngày) lên máy chủ dự phòng hoặc cloud. Trường hợp sự cố (phần cứng hỏng, mất điện), hệ thống cần cơ chế recovery để khôi phục nhanh chóng (mục tiêu RTO/RPO hợp lý).  
- **Nhật ký hệ thống (Audit log):** Mọi thao tác quan trọng (thêm/xóa/sửa hồ sơ, cập nhật thanh toán, thay đổi quyền) đều phải ghi nhật ký. Log ghi rõ ai thực hiện, lúc nào, thay đổi gì. Ví dụ, khi xóa hồ sơ học sinh, log ghi tên quản trị viên và bản sao dữ liệu bị xóa. Đây là yêu cầu quan trọng để truy vết khi có tranh chấp hoặc kiểm tra.  

## Yêu cầu phi chức năng và tích hợp 
- **Hiệu năng (Performance):** Hệ thống web phải phản hồi nhanh (< 2 giây cho thao tác cơ bản) với tải dự kiến ban đầu (ví dụ 200 người dùng đồng thời). Có khả năng mở rộng khi số lượng học sinh/hồ sơ tăng gấp đôi. Hệ thống có thể là ứng dụng web hoặc web-app, thiết kế responsive để sử dụng tốt trên di động/máy tính bảng cho huấn luyện viên và phụ huynh.  
- **Giao diện (Usability):** Giao diện Tiếng Việt dễ hiểu, đơn giản – phù hợp với đối tượng phổ thông (phụ huynh ở quê, không quen công nghệ). Hỗ trợ chuyển đổi nhanh giữa các module. Nếu có ứng dụng di động (app) cho phụ huynh/học sinh, cần thân thiện và nhận thông báo đẩy. 
- **Tính sẵn sàng và đáng tin cậy:** Hệ thống cần có SLA đảm bảo 99% uptime hàng tháng (không có thời gian chết quá lâu). Trong thời gian bảo trì, cần cảnh báo người dùng (maintenance mode).  
- **Tích hợp thanh toán & thông báo:** Kết nối cổng thanh toán MoMo/ZaloPay/Ngân lượng/credit card (qua API), để học viên tự thanh toán học phí online. Tích hợp SMS Gateway với nhà cung cấp (VD: vnopi, 1SMS) để gửi SMS và tích hợp Zalo API gửi tin nhắn tự động. Cho phép gửi email qua SMTP hoặc các dịch vụ email marketing (ví dụ Mailchimp) để gửi newsletter.  
- **Bảo trì và cập nhật:** Cấu trúc phần mềm phải cho phép cập nhật nâng cấp dễ dàng (module hóa). Tài liệu hướng dẫn sử dụng hệ thống cho quản trị, nhân viên và phụ huynh cần được chuẩn bị.  

## Quy trình nghiệp vụ và tình huống ngoại lệ 
Chúng tôi mong muốn hệ thống hỗ trợ các quy trình chuẩn của CLB, đồng thời xử lý tình huống bất thường. Ví dụ:
1. **Quy trình đăng ký học:** Phụ huynh điền form → hệ thống tạo đơn đăng ký → Lễ tân duyệt → lập hợp đồng/tài khoản → đóng học phí → kích hoạt học viên. Nếu phụ huynh trả phí chưa đủ (công nợ), hệ thống lưu trạng thái “nợ học phí” cho đến khi hoàn tất. Ngoại lệ: Nếu thông tin cá nhân nhập sai (điện thoại), hệ thống yêu cầu xác nhận lại thông tin (form chỉnh sửa).  
2. **Quy trình điểm danh-thanh toán:** Học sinh đến lớp, được HLV điểm danh. Nếu một học sinh không điểm danh 3 buổi liên tiếp, hệ thống gửi thông báo (qua SMS/email) nhắc xin phép nghỉ. Học sinh có thể nộp đơn nghỉ qua hệ thống; kèm theo lý do, Admin quyết định có cho phép nghỉ/giải quyết công nợ.  
3. **Xử lý thanh toán thất bại:** Hệ thống tự động thử lại thu tiền (qua thẻ) tối đa 3 lần. Nếu hết lần vẫn thất bại, đặt công nợ và gửi thông báo thúc nợ cho phụ huynh. Nếu sau 30 ngày vẫn chưa đóng, khóa tài khoản học viên (không cho lên lớp cho đến khi nộp).  
4. **Thi đai và sự kiện:** Trước kỳ thi đai, Hệ thống thông báo rộng rãi, cho phép học sinh đăng ký trước qua module. Trong trường hợp có học sinh không đủ điều kiện (chưa đủ thời gian tập), hệ thống cảnh báo và không cho đăng ký (có thể cho đăng ký và gắn cờ ngoại lệ để Admin duyệt).  
5. **Tạm ngừng kinh doanh (force majeure):** Ví dụ dịch bệnh, toàn bộ buộc nghỉ. Hệ thống phải cho phép tạm dừng tính học phí và điểm danh tập theo thời gian quy định, mở lại khi bình thường.  

Ngoài ra, chúng tôi liệt kê một số **tình huống ngoại lệ** cần lưu ý: 
- **Học sinh chuyển lớp/gián đoạn:** Nếu học sinh yêu cầu chuyển từ lớp này sang lớp khác (cùng CLB), hệ thống lưu lịch sử chuyển lớp. Nếu gián đoạn học (tự ý bỏ), lưu ngày nghỉ học chính thức.  
- **Sai sót dữ liệu:** Nếu nhập sai học phí hay ngày sinh, hệ thống phải cho phép sửa đổi với ghi log.  
- **Mất quyền truy cập:** Nếu quên mật khẩu, hệ thống có chức năng khôi phục (qua email/SMS); nếu phụ huynh không còn sử dụng số điện thoại cũ, cần quy trình cập nhật mới.  

## Tiêu chí nghiệm thu 
Để đánh giá hoàn thành, chúng tôi đề xuất các tiêu chí nghiệm thu (acceptance criteria) chi tiết theo từng nhóm chức năng chính. Ví dụ:
- **Hồ sơ học sinh:** Khi thêm học sinh mới, hệ thống lưu đủ các trường cơ bản, hiển thị trên danh sách, và cho phép tìm kiếm. (Test: tạo học sinh giả định, tìm kiếm theo tên, xem profile hiển thị đầy đủ; xóa học sinh và kiểm tra log).  
- **Đăng ký/học phí:** Cho phép đăng ký học trực tuyến; kiểm thử: nhập đơn mới, hệ thống sinh tài khoản học viên, có thể tạo và in hóa đơn học phí. Khi học sinh thanh toán bằng thẻ, hệ thống nhận tiền vào đúng trường học phí (kiểm thử sandbox API MoMo/ZaloPay).  
- **Điểm danh:** Thử điểm danh cho một lớp mẫu; kiểm tra báo cáo điểm danh khớp. Test cảnh báo vắng: đặt giả lập học sinh nghỉ 3 ngày, xem hệ thống gửi được tin nhắn hay email.  
- **Cấp đai:** Kiểm thử dữ liệu học sinh đủ điều kiện: hệ thống gửi thông báo thi đai; sau khi nhập kết quả (đạt/không), xác nhận đai của học sinh được cập nhật và lưu lịch sử trong profile.  
- **Báo cáo:** Tạo dữ liệu mẫu (10 học sinh học hết tháng), chạy báo cáo doanh thu tháng, kiểm tra số liệu khớp (ví dụ so sánh với tính toán excel).  
- **Bảo mật:** Đảm bảo vai trò không vượt quyền hạn. Test thử: huấn luyện viên không thể thấy module tài chính hoặc đổi lịch của lớp khác.  
- **Giao diện/Phiên bản tiếng Việt:** Đảm bảo tất cả giao diện và thông báo lỗi là tiếng Việt dễ hiểu.  

Mỗi tiêu chí nghiệm thu trên sẽ do nhóm QA và khách hàng kiểm thử trước khi bàn giao.

## Phân kỳ MVP và giai đoạn mở rộng 
Chúng tôi đề xuất thực hiện dự án theo các pha (mốc giới hạn khả năng tối thiểu - MVP) và giai đoạn nâng cấp (extension) như sau:

- **MVP (Pha 1 – Yêu cầu cốt lõi):** Quản lý hồ sơ học viên/hồ sơ huấn luyện viên, tạo và phân lớp, điểm danh, tính và thu học phí định kỳ với hóa đơn/biên nhận, báo cáo tài chính cơ bản (tổng doanh thu, công nợ). Các chức năng cơ sở như phân quyền người dùng, báo cáo danh sách học sinh và điểm danh. Tất cả giao diện cơ bản hoàn chỉnh. Đảm bảo tích hợp một cổng thanh toán (ví dụ MoMo) và có cơ chế gửi thông báo email/SMS.  
- **Pha 2 (Mở rộng, Taekwondo đặc thù):** Thêm tính năng quản lý đai – thi đai và lịch sử cấp đai, module bán hàng đồng phục – thiết bị, quản lý sự kiện/giải đấu. Phát triển phần mềm chat nội bộ, thông báo nhóm, cổng thông tin phụ huynh. Cải thiện báo cáo (doanh thu chi tiết theo lớp, báo cáo tiến độ đai).  
- **Pha 3 (Tối ưu nâng cao):** Tích hợp app di động cho gia đình; triển khai tiếp cổng thanh toán khác (ZaloPay, ngân hàng); tích hợp Zalo chatbot/notification; cải tiến AI (ví dụ nhắc lịch tự động thông minh). Hỗ trợ đa chi nhánh, đa ngôn ngữ nếu cần (tiếng Anh cho HLV nước ngoài).  

Ưu tiên của chúng tôi là hoàn thành **Pha 1** thật ổn định, sau đó bổ sung các tính năng nâng cao theo Pha 2-3, đảm bảo mỗi giai đoạn đều có thể vận hành độc lập và đủ giá trị cho CLB.

## Tính năng đặc thù Taekwondo (Đặc thù ngành) 
- **Theo dõi tiến độ kỹ thuật (skills):** Ngoài thông tin cơ bản, hệ thống nên theo dõi trình độ kỹ thuật theo khung chương trình đai (mỗi đai yêu cầu những bài quyền và kỹ thuật nhất định). Ví dụ, chuẩn WT/ITF: các bài quyền liên quan và cấp bậc nhào lộn, đối luyện tương ứng. Phần mềm cần cho phép giám sát từng mục yêu cầu này (tương tự “skill tracking”) để HLV đánh giá học sinh đạt bao nhiêu phần trăm chuẩn bị cho đai mới.  
- **Tài khoản gia đình (family account):** Taekwondo thường là thể thao gia đình. Hệ thống phải hỗ trợ tính năng đặt nhiều học sinh vào một tài khoản chung (ví dụ cha mẹ trả một hoá đơn cho cả gia đình). Tài khoản này có thể áp mã giảm giá chung cho cả nhóm.  
- **Tùy chỉnh khung luyện tập:** Do từng trường phái (Hàn Quốc – WT, ITF, cổ truyền) có chương trình riêng, hệ thống phải linh hoạt cho phép CLB thiết lập chương trình kỹ năng riêng.  
- **Các hoạt động nhóm đặc biệt:** Ví dụ thi đấu đối kháng nội bộ, tổ chức lớp võ lễ, show trình diễn… Hệ thống có thể cho phép tạo sự kiện đặc thù (VD: “Lễ xuất đai cuối năm”) và cho phép các nhóm/đội truy cập riêng.  
- **Ngôn ngữ chuyên ngành:** Giao diện quản trị viên ngoài tiếng Việt cũng nên bổ sung các thuật ngữ Hàn – Anh (ví dụ tên bài quyền, tên đai) nếu CLB làm quốc tế hoặc có huấn luyện viên nước ngoài.  

### Ưu tiên và yêu cầu lựa chọn
Chúng tôi phân chia yêu cầu thành **bắt buộc**, **nên có**, **tùy chọn** như sau:
- **Bắt buộc:** Quản lý học viên, điểm danh, thu học phí, báo cáo thu chi, theo dõi cấp đai và điều kiện thi đai, phân quyền người dùng cơ bản. Không thể thiếu vì ảnh hưởng trực tiếp tới vận hành CLB hàng ngày.  
- **Nên có:** Chức năng trao đổi trực tuyến (chat lớp, email/SMS thông báo), ghi chú huấn luyện học viên, module bán hàng đồng phục, báo cáo nâng cao, tích hợp ứng dụng di động. Những tính năng này giúp nâng cao chất lượng dịch vụ và tiện ích, là yêu cầu ưu tiên sau chức năng cốt lõi.  
- **Tùy chọn:** Livestream lớp học, game/ứng dụng di động học võ, AI nhắc luyện tập, tích hợp đa ngôn ngữ, tính năng đặt phòng tập online. Những đề xuất này hay nhưng không bắt buộc ở giai đoạn đầu.

### Câu hỏi cần làm rõ 
1. **Số lượng người dùng và chi nhánh:** CLB có bao nhiêu chi nhánh, huấn luyện viên, học viên hiện tại? Dữ liệu này ảnh hưởng đến thiết kế hiệu năng và phân quyền. Giả định CLB hiện có ~300 học sinh, 10 HLV, 2 chi nhánh.  
2. **Tích hợp hệ thống hiện tại:** CLB đã có phần mềm kế toán hay quản lý khác không? Cần kết nối song song hay nhập xuất dữ liệu? Ví dụ, có ERP hoặc phần mềm kế toán đang sử dụng?  
3. **Yêu cầu đặc biệt cho trẻ em:** Có phải thu thập dữ liệu sức khỏe hoặc bảo hiểm y tế của học sinh không? (Nếu có, cần tính năng lưu trữ thêm).  
4. **Ngân sách & hạ tầng:** CLB đang có server riêng hay muốn hệ thống cloud? Có yêu cầu về hosting tại Việt Nam hoặc bảo mật dữ liệu không?  
5. **Yêu cầu báo cáo:** Báo cáo nào cần ưu tiên (ví dụ: báo cáo doanh thu, thống kê học viên) và ở định dạng nào (Excel, PDF)?  
6. **Khả năng mở rộng:** Trong tương lai, CLB có mở rộng sang môn khác không (ví dụ Karate, Judo)? Hệ thống cần tính đa môn hay chỉ chuyên Taekwondo?  

### Giả định 
- Giả định CLB sử dụng hệ thống trên nền web, truy cập qua trình duyệt.  
- Giả định tất cả người dùng đều sử dụng thiết bị được kết nối internet; HLV và nhân viên có máy tính/di động, học viên dưới 16 tuổi sử dụng tài khoản phụ huynh trên điện thoại.  
- Giả định CLB có nguồn lực IT tối thiểu để bảo trì (hoặc ký hợp đồng dịch vụ).  
- Giả định tuân thủ Luật Trẻ em và các quy định quốc gia về bảo vệ dữ liệu (không áp đặt tiêu chuẩn nước ngoài nếu chưa có tại Việt Nam).  

## Kết luận 
Trên đây là **toàn bộ yêu cầu nghiệp vụ chi tiết** mà chúng tôi (khách hàng) mong muốn tích hợp trong hệ thống quản lý CLB võ thuật Taekwondo. Mỗi chức năng được mô tả cụ thể kèm ví dụ kiểm thử để đảm bảo rõ ràng, tránh mơ hồ. Chúng tôi đề nghị phân kỳ dự án theo MVP như trên, ưu tiên các chức năng cơ bản trước rồi mở rộng theo giai đoạn. Mọi bổ sung ý kiến, yêu cầu chi tiết thêm rất hoan nghênh để hệ thống hoàn thiện đúng kỳ vọng và hỗ trợ công tác quản lý CLB một cách hiệu quả nhất.

**Nguồn tham khảo:** Các gợi ý và ví dụ được trích dẫn từ tài liệu của phần mềm quản lý CLB võ thuật (Class Manager, MyStudio) về các tính năng thiết yếu như theo dõi đai, thanh toán tự động, và công cụ giao tiếp, đảm bảo hệ thống đề xuất đều thực tiễn và hiện đại.