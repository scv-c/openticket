<div align="center">

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../docs/design/icon/mark/lockup-horizontal-dark.svg">
    <img src="../../docs/design/icon/mark/lockup-horizontal.svg" alt="Open ticket" height="40">
  </picture>
</p>

[English](../../README.md) · [简体中文](README_zh-Hans.md) · [繁體中文](README_zh-Hant.md) · [Español](README_es.md) · [Français](README_fr.md) · [Bahasa Indonesia](README_id.md) · [日本語](README_ja.md) · [한국어](README_ko.md) · [Русский](README_ru.md) · **Tiếng Việt** <!-- synced with README.md blob faa34e521ff16ab982bc41fc50a4016178632a74 -->

[![Docs](https://img.shields.io/badge/docs-scv--c.github.io%2Fopenticket-1f6feb)](https://scv-c.github.io/openticket/) [![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](../../LICENSE) [![Node 24 or newer](https://img.shields.io/badge/node-%3E%3D24-339933)](../../package.json) [![Tests](https://github.com/scv-c/openticket/actions/workflows/test.yml/badge.svg)](https://github.com/scv-c/openticket/actions/workflows/test.yml)

Open ticket, Manage projects with AI!

**[Đọc tài liệu](https://scv-c.github.io/openticket/)** (tiếng Anh)

</div>

# Open ticket

**Open ticket** là bảng công việc để bạn và Claude Code cùng làm việc. Bảng nằm trong khung xem trước của ứng dụng Claude trên máy tính hoặc trong một tab trình duyệt, còn cuộc trò chuyện Claude Code mà bạn đang mở sẵn thì lắng nghe bảng, chờ bất cứ điều gì xảy ra trên đó. Khi bạn bình luận trên một thẻ, di chuyển thẻ hay đổi hạn chót của nó, cuộc trò chuyện ấy sẽ nghe thấy, nên bạn không phải kể lại trong khung chat những gì mình vừa làm trên màn hình. AI cũng trả lời ngay trên bảng. Nó làm việc thông qua các lệnh của Open ticket, và những bình luận, ticket mới hay thay đổi trạng thái mà nó tạo ra sẽ hiện lên màn hình của bạn ngay khi nó thực hiện.

Một bảng chỉ có một người là bạn, cùng bao nhiêu vai trò AI tùy bạn thiết lập, chẳng hạn người lập kế hoạch và lập trình viên backend. Mỗi vai trò lắng nghe trong một cuộc trò chuyện riêng, hoặc một cuộc trò chuyện có thể đảm nhận thay công việc của vai trò khác. Những gì bạn làm trên một thẻ sẽ đến vai trò phụ trách thẻ đó, hoặc vai trò mà bạn gửi bình luận tới, nên nó tới đúng nơi vốn đã nắm ngữ cảnh. Bạn và AI cũng thấy bên kia đang xem thẻ nào (với AI, đó là ticket nó vừa đọc hoặc sửa gần nhất), nhờ vậy chỉ cần nói "dời cái này sang thứ Sáu" mà không cần số ticket. Khi AI cần một quyết định hay một câu trả lời, nó hỏi ngay trên thẻ, và nhãn **Waiting on me** ở trên cùng màn hình gom lại mọi việc đang chờ bạn.

Ticket là các tệp Markdown trong thư mục `openticket/` bên trong dự án của bạn. Bạn có thể đọc, diff và commit chúng như mọi phần mã khác, và chúng vẫn đọc được nếu một ngày bạn thôi dùng Open ticket. Bản thân Open ticket chỉ cần Node để chạy, không có gói nào phải cài.

![Bảng: bốn cột thẻ. Thẻ của bạn có viền xanh dương, thẻ mà AI Backend đang mở có viền xanh lá](../../docs/images/board.png)

Đây là bảng demo. Viền xanh dương có chữ **Me** đánh dấu thẻ bạn đang xem, còn viền xanh lá đánh dấu thẻ mà AI Backend đang xem. Những chiếc ghim ở góc thẻ chứa các luồng bình luận, và dấu ! màu đỏ trên ghim nghĩa là trong đó vẫn còn bình luận chưa đọc.

<br>

# Vì sao Open ticket thân thiện với AI

Phần lớn công cụ và console AI mà chúng tôi từng dùng chỉ hỗ trợ một chiều: cho bạn thấy AI đã làm gì và liên tục cập nhật. Chiều còn lại thì không có: khi bạn thay đổi điều gì trên màn hình ấy, không có gì đưa thay đổi đó quay về cuộc trò chuyện nơi AI đang làm việc. Chúng chủ yếu là các sản phẩm SaaS, hoặc các dịch vụ quản lý dự án với một cách làm việc cố định; AI có thể gửi cập nhật vào đó, nhưng chúng không có đường nào đi vào cuộc trò chuyện của AI. Open ticket bổ sung chiều còn thiếu ấy, từ bảng quay về cuộc trò chuyện đang làm việc.

Chúng tôi muốn người làm bất kỳ nghề gì cũng có thể tự vận hành một bảng kanban cho dự án của mình chỉ bằng cách trò chuyện với AI, mà không phải học một công cụ quản lý dự án trước. Hiện giờ việc cài đặt Open ticket vẫn cần đến terminal, nhưng sau đó AI lo phần ghi chép sổ sách bằng những lệnh đơn giản: tạo ticket, di chuyển chúng và ghi lại tiến độ, còn bạn theo dõi bảng, chỉ vào thẻ, bình luận và đưa ra quyết định.

Open ticket cũng được làm ra cho cách ngày càng nhiều người làm việc với AI: chia việc cho nhiều vai trò AI, hoặc dùng một môi trường AI của riêng mình. Mỗi vai trò AI lắng nghe trong cuộc trò chuyện riêng và học cách dùng bảng từ một tệp skill. Mọi thao tác đều là một lệnh shell bình thường và mỗi ticket là một tệp văn bản trong dự án của bạn, vì vậy bảng được thiết kế để dùng song song với một thiết lập như vậy.

<br>

# Bắt đầu nhanh

Bạn cần Node 24 trở lên và Claude Code. Open ticket được hỗ trợ trên macOS. Giao diện có tiếng Hàn và tiếng Anh: bảng mới bắt đầu bằng tiếng Hàn, muốn có bảng tiếng Anh thì nhờ AI tạo bảng tiếng Anh hoặc thêm `--lang en` vào `openticket init`, như các bước bên dưới đã làm. Skill dạy AI cách dùng bảng được cài theo ngôn ngữ của bảng, và sau đó bạn có thể đổi ngôn ngữ của bảng trong màn hình thiết lập của bảng. Trước hết, hãy lấy mã nguồn về một thư mục bất kỳ:

```bash
git clone https://github.com/scv-c/openticket
```

Sau đó hãy thiết lập một bảng trong dự án bạn muốn quản lý, bằng cách nhờ Claude Code hoặc tự làm thủ công. Cả hai cách đều dẫn đến cùng một kết quả: một bảng, các vai trò bạn đã chọn và một cuộc trò chuyện nhận công việc của từng vai trò. Bên dưới, `<openticket>` là thư mục bạn đã clone, còn `openticket` trong một lệnh là cách viết tắt của `node <openticket>/src/cli/main.js` (chạy `npm link` một lần trong thư mục đó để gõ `openticket` đúng như vậy).

| | Nhờ AI | Hoặc tự làm |
|---|---|---|
| Tạo bảng | Mở Claude Code trong dự án của bạn (`claude` trong terminal, hoặc mở thư mục đó trong ứng dụng Claude trên máy tính) rồi dán:<br>`Đọc <openticket>/skills/openticket/en/SKILL.md và thiết lập một bảng Open ticket tiếng Anh trong dự án này` | Trong dự án của bạn, chạy `openticket init --lang en` |
| Mở bảng | AI khởi động máy chủ của bảng và mở bảng | Chạy `openticket serve` trong dự án của bạn rồi mở địa chỉ mà nó in ra. Lần đầu mở, một chuyến tham quan ngắn sẽ cho bạn thấy mọi thứ nằm ở đâu |
| Vai trò | AI hỏi bạn muốn một cuộc trò chuyện AI đảm nhận tất cả hay muốn chia việc thành các vai trò, rồi dùng đúng những tên bạn đặt. Không có tên nào được đặt sẵn | Thêm từng vai trò dưới tên do bạn chọn trên màn hình thiết lập bảng, màn hình mà nút bánh răng ở trên cùng sẽ mở ra, hoặc bằng một lệnh như `openticket people add design Designer` |
| Cuộc trò chuyện | AI lắng nghe trong cuộc trò chuyện này, còn với các vai trò bạn thêm, nó hoặc đảm nhận công việc của chúng ngay tại đây, hoặc giúp bạn mở một cuộc trò chuyện riêng cho từng vai trò | Với mỗi vai trò, mở Claude Code trong dự án của bạn rồi dán `Bắt đầu lắng nghe trên bảng openticket với vai trò Designer (design)`, hoặc để một vai trò đang lắng nghe đảm nhận thay nó bằng `openticket people host design ai`. Màn hình Thành viên cho biết vai trò nào đang lắng nghe |
| Các bước đầu tiên | AI đặt lên bảng một thẻ có tên "Getting started with Open ticket" và dẫn bạn đi qua năm bước của thẻ, từ việc đưa công việc của bạn lên các thẻ đến việc hỏi về một thẻ bạn vừa bấm vào | Nói "Mở bảng và bắt đầu lắng nghe" trong cuộc trò chuyện đó, và trên một bảng chưa có ticket nào, AI sẽ đề nghị đúng thẻ ấy |

Khi AI mở bảng cho bạn, nó dùng một liên kết kết thúc bằng `?session=…`. Một phiên là một cuộc trò chuyện AI đang mở, và khi bạn mở bảng qua liên kết này, bảng sẽ biết màn hình của bạn thuộc về cuộc trò chuyện nào, nên mọi thao tác bạn làm ở đó mà không dành cho một vai trò cụ thể đều được gửi tới cuộc trò chuyện ấy. Ứng dụng Claude trên máy tính mở liên kết trong khung xem trước. Nếu dùng terminal, hãy dán liên kết vào thanh địa chỉ của trình duyệt, và nếu lỡ mất liên kết, hãy nhờ AI chạy lại `openticket url`.

Nếu bị kẹt, hãy mở Claude Code ở thư mục gốc của `openticket` đã clone về, rồi dán:

```
Đọc docs/readme/README_vi.md và skills/openticket/en/SKILL.md, rồi giúp tôi thiết lập Open ticket trong dự án của tôi ở <đường dẫn> và cho tôi biết cần bấm vào đâu.
```

## Xem qua các màn hình trước

Muốn xem qua trước khi kết nối AI, hãy khởi động bảng demo. Các ticket, bình luận và bốn vai trò AI của nó (người lập kế hoạch, lập trình viên frontend, lập trình viên backend và người rà soát pháp lý) đều là nội dung hư cấu, dựng riêng cho bản demo. Bảng trong dự án của chính bạn chỉ bắt đầu với bạn và một AI, còn các vai trò khác do bạn tự thêm và đặt tên.

```bash
cd openticket
node src/cli/main.js init --sample --lang en --board demo/openticket
npm run demo
```

Dòng thứ hai tạo một bảng demo tiếng Anh trong `demo/openticket`, rồi `npm run demo` khởi động máy chủ của bảng ngay trong terminal này. Hãy để terminal đó tiếp tục chạy (Ctrl+C sẽ dừng máy chủ) và mở <http://127.0.0.1:4519>. Bạn sẽ thấy sáu thẻ trong bốn cột To do, Doing, Review và Done. Nhãn **Waiting on me** ở trên cùng hiện bốn mục, vì bản demo bắt đầu với một quyết định bạn cần đưa ra, hai câu hỏi bạn cần trả lời và một task đã xong là T-15 đang chờ bạn duyệt.

Nếu không có dòng thứ hai, `npm run demo` tạo bảng demo bằng tiếng Hàn. Nếu bạn đã chạy demo rồi thì xóa `demo/` trước.

<br>

# Hai cách dùng

Bạn có thể tự đưa việc lên bảng hoặc nhờ AI làm trong cuộc trò chuyện. Cả hai tạo ra cùng một loại thẻ, và bạn có thể trộn hai cách trên một bảng.

- **Trên bảng.** Ở cuối cột To do, bấm **+ Add a card**, viết việc cần làm trong một dòng và chọn người phụ trách. Chọn **Me** rồi bấm **Add** để giữ làm thẻ của bạn. Chọn một vai trò AI rồi bấm **Hand over**, thẻ sẽ chuyển cho vai trò đó kèm một bình luận nhờ nó nhận việc, và cuộc trò chuyện đang lắng nghe cho vai trò đó bắt đầu làm ngay.
- **Trong cuộc trò chuyện.** Nói với AI điều bạn cần bằng lời của chính bạn. AI tạo thẻ hoặc nhận lại thẻ đã có, ghi tiến độ vào đó khi làm, rồi nộp lại cùng những gì nó đã xác minh.

Những gì bạn làm trên màn hình đến vai trò AI phụ trách thẻ, hoặc vai trò bạn gửi bình luận tới. Những gì AI làm hiện trên màn hình của bạn ngay và không đánh thức ai.

<br>

# Một vòng diễn ra thế nào

<p align="center"><img src="../../docs/images/how-it-works.svg" width="560" alt="Một vòng: thao tác của bạn trên bảng đi qua máy chủ cục bộ tới cuộc trò chuyện AI mà nó hướng tới, AI trả lời bằng một lệnh và kết quả hiện ngay trên bảng của bạn, còn mỗi ticket vẫn là một tệp văn bản thuần trong dự án của bạn"></p>

Thứ duy nhất nằm giữa bảng và cuộc trò chuyện của bạn là một máy chủ nhỏ trên chính máy tính của bạn. Khi bắt đầu lắng nghe, AI để `openticket wait` chạy nền, và lệnh đó chờ cho đến khi bạn làm gì đó trên bảng. Lúc đó máy chủ ghi lại việc bạn làm, in ra một dòng mô tả và kết thúc lệnh. Claude Code đánh thức một cuộc trò chuyện mỗi khi một lệnh chạy nền của nó kết thúc, nên AI đọc dòng đó, trả lời bằng các lệnh Open ticket rồi lại bắt đầu chờ, trong khi máy chủ hiển thị kết quả trên màn hình của bạn.

Bình luận, lựa chọn, phê duyệt và trả lại sẽ đánh thức cuộc trò chuyện ngay lập tức. Di chuyển thẻ, đổi ngày và các chỉnh sửa khác sẽ chờ đến khi bạn ngừng tay (mặc định ba giây) rồi mới được gửi đi cùng lúc, nên sắp xếp lại năm thẻ cũng chỉ đánh thức một cuộc trò chuyện đang lắng nghe một lần. Nếu bạn đã đặt một lệnh hoặc địa chỉ web để nhận sự kiện (xem "Những gì rời khỏi máy tính của bạn"), từng thay đổi sẽ được gửi riêng lẻ. Việc chờ không tốn gì, còn mỗi lần đánh thức là một lượt trao đổi bình thường trong cuộc trò chuyện đó và được tính vào mức sử dụng của bạn như mọi tin nhắn khác.

Những thay đổi do AI tạo ra không bao giờ đánh thức ai cả, nhờ vậy hai vai trò AI không thể kích hoạt lẫn nhau thành một vòng lặp vô tận. Các vai trò AI vẫn có thể để lại bình luận cho nhau trên thẻ, và vai trò kia sẽ đọc chúng vào lần được đánh thức tiếp theo.

Máy chủ ghi mọi sự kiện theo thứ tự vào `openticket/events.jsonl` và nhớ mỗi vai trò đã đọc tới đâu. Một cuộc trò chuyện đã ngừng lắng nghe một thời gian, hoặc một cuộc trò chuyện mới cho cùng vai trò, sẽ nhận lại những gì đã bỏ lỡ ngay khi lắng nghe trở lại.

Open ticket không dùng MCP. MCP cho phép AI gọi các công cụ của máy chủ, nhưng không cho máy chủ cách nào để bắt đầu một lượt trong cuộc trò chuyện đang không hoạt động, hay mở một cuộc trò chuyện mới. Nếu dùng MCP, AI chỉ biết bạn đã làm gì trên màn hình vào lần tới nó tự quyết định kiểm tra bảng.

<br>

# Những gì rời khỏi máy tính của bạn

Máy chủ của bảng chỉ lắng nghe trên `127.0.0.1`, nên các máy khác không thể truy cập vào, và nó không tự gửi gì ra ngoài. Các màn hình cũng không gửi yêu cầu nào ra internet, ngay cả phông chữ cũng đi kèm sẵn trong mã nguồn. Thứ thực sự rời khỏi máy tính của bạn là những gì AI đọc từ bảng: chúng được gửi tới dịch vụ AI của bạn cùng phần còn lại của cuộc trò chuyện, kể cả những dòng ngắn mà hook thêm vào mỗi tin nhắn bạn gửi (xem phần "Dùng trong dự án của bạn").

Bạn cũng có thể cho Open ticket chuyển sự kiện tới một lệnh hoặc một địa chỉ web đặt trong `openticket/config.local.json`, dành cho những sự kiện không có cuộc trò chuyện nào đang lắng nghe nhận lấy. Nó chạy lệnh đó với sự kiện ở dạng JSON qua đầu vào chuẩn, hoặc gửi cùng đoạn JSON đó tới địa chỉ bằng POST. Nếu vai trò mà sự kiện dành cho có một cuộc trò chuyện trong bảy ngày qua mà hiện không lắng nghe, JSON mang ID của cuộc trò chuyện đó trong `roles[].session`, và lệnh cũng nhận nó qua biến môi trường `OPENTICKET_SESSION`, để chương trình tiếp tục cuộc trò chuyện ấy thay vì mở cuộc mới. Hãy để chương trình thêm `--as <role>` vào mọi lệnh ghi vào bảng. Nếu thiếu, lần ghi đó sẽ bị từ chối hoặc bị tính là của bạn và gửi đi lần nữa. Nó chỉ làm vậy sau khi bạn cho phép, bằng cách khởi động máy chủ với `openticket serve --allow-delivery` hoặc đặt `OPENTICKET_ALLOW_DELIVERY=1`. Tệp đó có thể nằm sẵn trong một thư mục bảng mà người khác đưa cho bạn, và lệnh trong đó không bao giờ nên chạy chỉ vì bạn mở bảng của họ.

<br>

# Quy tắc nên biết

Ticket có bốn cấp: cột mốc › epic › feature › task. Cột mốc là một mục tiêu có ngày đích, chẳng hạn lần phát hành đầu tiên. Epic là một phần lớn trong đó, chẳng hạn tài khoản; feature là một chức năng, chẳng hạn đăng nhập; còn task là một phần việc, chẳng hạn bản kế hoạch màn hình đăng nhập. Task là đơn vị nhỏ nhất và không thể chứa ticket khác.

Khoảng ngày của ticket cha luôn bao trọn khoảng ngày của các ticket con. Kéo dài một ticket con vượt quá ticket cha thì ticket cha cũng giãn ra theo, lần lượt lên tận cấp trên cùng. Ticket cha có ngày khớp đúng với các ticket con cũng sẽ co lại theo khi chúng ngắn đi, còn ticket cha mà bạn đã chừa thêm khoảng trống thì vẫn giữ nguyên khoảng trống đó. Khi một thay đổi bạn làm trên màn hình sẽ dời ngày của các ticket khác, màn hình sẽ cho bạn thấy đó là những ticket nào trước khi lưu.

Khi AI làm xong một task, nó chuyển thẻ sang cột Review kèm bằng chứng, tức là những gì nó đã xác minh và những gì nó không xác minh được. Trên một bảng mới, thẻ sau đó đi thẳng sang cột Done và hiện trong **Recently finished**, trừ khi trên thẻ vẫn còn một lựa chọn hay câu trả lời đang chờ bạn, khi đó nó sẽ đợi ở cột Review. Quyền quyết định vẫn thuộc về bạn. Lựa chọn và câu trả lời là những gì xuất hiện trong **Waiting on me**, và dù AI có trình bày các phương án kèm rủi ro và một đề xuất, nó chỉ ghi lại lựa chọn mà bạn thực sự đưa ra. Nếu bạn muốn tự duyệt việc đã xong, hãy nói với AI, khi đó việc phê duyệt cũng sẽ xuất hiện trong **Waiting on me**. Bảng demo bắt đầu theo cách đó, nên T-15 đang chờ bạn duyệt.

<br>

# Bốn màn hình

Cả bốn màn hình đều hiển thị cùng các ticket và cập nhật ngay khi có gì thay đổi.

| Màn hình | Bạn thấy gì | |
|---|---|---|
| Bảng `/` | Thẻ theo từng cột. **Waiting on me** cho phép chọn, phê duyệt và trả lời ngay tại chỗ, còn nhãn **Overdue** chỉ hiện các thẻ chưa xong mà đã quá hạn | <img src="../../docs/images/turn.png" width="320" alt="Khung Waiting on me mở trên bảng"> |
| Ticket `/detail.html?id=T-12` | Tổng quan, các bước, những gì đã và chưa xác minh, quyết định cần đưa ra, hình ảnh, bình luận | <img src="../../docs/images/detail.png" width="320" alt="Chi tiết ticket"> |
| Dòng thời gian `/gantt.html` | Thanh thời gian từ cột mốc xuống từng task, chỉ để xem. Các nhãn ở trên cùng lọc chúng thành công việc **All**, **Open**, **Finished** hoặc **Overdue** | <img src="../../docs/images/gantt.png" width="320" alt="Dòng thời gian"> |
| Thành viên `/people.html` | Từng người và từng vai trò AI cùng các thẻ của họ, và AI đó có đang lắng nghe không | <img src="../../docs/images/people.png" width="320" alt="Thành viên"> |

Sprint là một khoảng ngày có tên, dùng để gom các task lại. Khi bảng có sprint, một nút sprint ở đầu hàng bộ lọc trên Bảng, Dòng thời gian và Thành viên sẽ hiện công việc của một sprint, bắt đầu với sprint có chứa ngày hôm nay. Thêm và sửa sprint trong mục **Sprints** của màn hình thiết lập bảng, hoặc nhờ AI. Chi tiết có trong [Tham quan bảng](https://scv-c.github.io/openticket/board-tour.html#choosing-a-sprint) và [Thiết lập](https://scv-c.github.io/openticket/settings.html#sprints) của tài liệu (cả hai đều bằng tiếng Anh).

<br>

# Nói với AI như thế này

Bạn không cần học các lệnh, vì skill đã dạy chúng cho AI. Cứ nói bằng lời của chính bạn:

| Bạn nói | Điều gì xảy ra |
|---|---|
| "Mở bảng và bắt đầu lắng nghe" | Khởi động máy chủ nếu cần, mở bảng và tiếp tục lắng nghe |
| "Dời cái này sang thứ Sáu" | Đọc thẻ bạn đang xem, dời hạn chót của nó và cho bạn biết ngày nào của ticket cha đã dời theo |
| "Có gì đang chờ tôi không?" | Liệt kê những gì đang chờ bạn: chọn, phê duyệt, trả lời |
| "Cho tôi xem bảng" | Vẽ bảng ngay trong khung chat, theo dạng mà khung chat hiển thị được |
| "Tạo một task cho câu thông báo lỗi dưới T-10" | Tạo ticket dưới đúng ticket cha |
| "Kiểm tra bảng" | Liệt kê những gì sai: tệp hỏng, ticket cha và ngày vi phạm quy tắc, ảnh không phải WebP, tệp vượt giới hạn kích thước |
| "Thêm cột QA" | Thêm hoặc đổi tên cột trên bảng. Một bảng có từ ba đến bảy cột |
| "Đặt tuần sau thành một sprint" | Thêm một sprint với các ngày của tuần sau. Sprint chỉ thay đổi khi bạn yêu cầu, và trước khi xóa một sprint, AI cho bạn xem những thẻ nào sẽ chuyển sang **Not in a sprint** |
| "Việc đã xong để tôi tự duyệt" | Việc đã xong sẽ chờ bạn duyệt ở cột Review. Nói "Tự động đóng việc đã xong" để quay lại như cũ |
| Bình luận trên thẻ để hỏi AI | AI trả lời ngay trên thẻ đó, không phải trong khung chat |

Khi một thay đổi cũng sẽ rút ngắn các ticket khác, AI sẽ hỏi bạn trước, ví dụ: "Dời hạn chót của T-10 sang ngày 8/12 sẽ rút ngắn luôn task T-13 bên dưới từ ngày 10/12 xuống ngày 8/12. Tiếp tục nhé?"

<br>

# Dùng trong dự án của bạn

Trong phần "Bắt đầu nhanh", AI chạy `init` giúp bạn. Muốn tự chạy, hãy vào thư mục gốc của dự án:

```bash
cd my-project
node <path-to-openticket>/src/cli/main.js init --lang en
```

Lệnh này cài bốn thứ và không bao giờ ghi đè những gì đã có, nên chạy lại cũng an toàn:

- `openticket/`, thư mục của bảng.
- `.claude/skills/openticket/`, skill theo ngôn ngữ của bảng: bản sao của `skills/openticket/en/` trong kho mã này nếu là bảng tiếng Anh, hoặc của `skills/openticket/` nếu là bảng tiếng Hàn. Claude Code tìm skill của một dự án trong `.claude/skills/`, và chính skill này dạy cho AI các lệnh cùng quy tắc của bảng.
- Một mục `openticket` trong `.claude/launch.json`, giúp ứng dụng Claude trên máy tính mở bảng trong khung xem trước. AI cũng tìm thấy lệnh `openticket` qua mục này, nên không cần thêm gì vào PATH của bạn.
- Một hook trong `.claude/settings.json` thêm ba dòng ngắn vào mỗi tin nhắn bạn gửi: bảng là gì, quy tắc ghi công việc lên bảng và trạng thái hiện tại, tức là thẻ bạn đang xem, việc đang làm và số việc đang chờ bạn và chờ AI. Nếu cuộc trò chuyện đó lắng nghe với một vai trò có ghi chú về những gì nó làm hoặc có agent hay skill để làm theo, hook sẽ thêm dòng thứ tư để hiển thị chúng. Nhờ vậy, việc bạn giao trong khung chat sẽ được ghi vào một ticket, có ghi chú tiến độ trong lúc làm và có bằng chứng đính kèm khi AI nộp việc để xem lại.

`init` giữ nguyên các mục và thiết lập khác trong những tệp đó. Tắt bớt từng phần bằng `--no-skill`, `--no-preview` hoặc `--no-hook`, và thêm các ticket cùng vai trò demo hư cấu bằng `--sample`. Sau đó mở Claude Code trong dự án và nói "Mở bảng và bắt đầu lắng nghe". Trên một bảng chưa có ticket nào, AI sẽ hỏi trước xem bạn muốn thiết lập các vai trò thế nào, rồi dẫn bạn đi qua thẻ Getting started. Muốn dùng skill mới hơn về sau, hoặc dùng skill theo ngôn ngữ mới sau khi bạn đổi ngôn ngữ của bảng, hãy xóa `.claude/skills/openticket/` rồi chạy lại `init`.

Khi AI thêm một vai trò từ một trong các agent Claude Code của bạn, chẳng hạn một agent trong `.claude/agents/` của dự án, nó ghi tên agent đó vào vai trò, làm agent hoặc skill mà vai trò đó làm theo. Một cuộc trò chuyện về sau lắng nghe với vai trò đó sẽ làm theo cùng agent hoặc skill ấy, nên bạn không cần nêu tên nó khi mở cuộc trò chuyện. Chi tiết có trong phần "Câu hỏi thường gặp", ở mục về vai trò AI.

## Dự án đang tiến hành

Hãy nói với AI "Chuyển những gì chúng ta đã làm đến giờ lên bảng". AI đọc tài liệu và lịch sử git của bạn bằng `openticket survey` và cho bạn xem một cây ticket nháp gồm việc đã xong, việc đang làm và việc tiếp theo. Khi bạn đồng ý, nó thêm tất cả một lần bằng `openticket import`. Các tệp trong dự án chỉ được đọc, không bao giờ bị thay đổi. Nếu `init` tìm thấy một kho git hoặc các tệp Markdown ở thư mục gốc của dự án, nó sẽ gợi ý cách này khi chạy xong, và trên một bảng mới, AI đề nghị cách này như một bước của thẻ Getting started.

## Git

Thư mục bảng có `.gitignore` riêng, giữ hai thứ nằm ngoài git: `openticket/run/`, nơi máy chủ lưu ghi chú trong lúc chạy, và `openticket/config.local.json`, nơi chứa thiết lập chỉ dành cho máy tính này. Thiết lập, ticket, bình luận, ảnh và lịch sử thì tùy bạn commit nếu muốn giữ chúng trong kho mã. Open ticket không bao giờ commit hay push thay bạn, và nó chỉ đọc lịch sử git cho `openticket survey`.

## Ảnh và kiểm tra bảng

Ảnh bạn dán trên màn hình hoặc đính kèm bằng `openticket attach` được lưu dưới dạng WebP, thường nhỏ chưa bằng một nửa so với cùng ảnh đó ở dạng PNG, nhờ vậy bảng bạn commit vẫn gọn nhẹ. Open ticket tự chuyển đổi PNG mà không cần thư viện xử lý ảnh nào, và nếu ảnh sau khi chuyển vẫn vượt giới hạn 1 MB, nó sẽ thu nhỏ ảnh cho đến khi vừa. Nó không chuyển được JPEG hay GIF, nên những ảnh đó bị từ chối kèm lý do, ảnh WebP vượt giới hạn cũng vậy.

Vì ticket là các tệp thông thường mà cả người lẫn AI đều có thể sửa trực tiếp, máy chủ kiểm tra toàn bộ bảng sau mỗi 10 thay đổi và báo cho màn hình cùng AI đang lắng nghe khi có gì sai. Bạn có thể chạy cùng phép kiểm tra đó bất cứ lúc nào bằng `openticket doctor`, còn `openticket webp --all` chuyển một lần toàn bộ ảnh PNG cũ của bảng sang WebP. Cả hai con số đều là thiết lập trong `openticket/config.json`: `check.everyEdits` là con số 10 thay đổi, đặt bằng 0 thì tắt kiểm tra, còn `content.maxBytes` là giới hạn 1 MB. Đổi chúng ở màn hình thiết lập của bảng hoặc bằng `openticket config`.

<details>
<summary>Cấu trúc thư mục</summary>

```
my-project/
├─ .claude/
│  ├─ skills/openticket/   skill, do init sao chép vào
│  ├─ launch.json          thiết lập xem trước, init thêm mục openticket
│  └─ settings.json        thiết lập hook, init thêm một hook
└─ openticket/              mọi thứ của bảng đều ở đây
   ├─ config.json           cấp, cột, thành viên, sprint, cảnh báo nào cần hỏi, cách duyệt việc đã xong, kiểm tra bảng, giới hạn kích thước
   ├─ config.local.json     chỉ cho máy này: cuộc trò chuyện AI mặc định, lệnh hoặc địa chỉ nhận sự kiện, cổng. Không đưa vào git
   ├─ events.jsonl          lịch sử: ai làm gì và khi nào, mỗi việc một dòng
   ├─ tickets/
   │  ├─ M-1.md             một cột mốc
   │  ├─ T-12.md            một ticket = một tệp văn bản
   │  └─ T-12.comments.md   bình luận của nó
   ├─ images/T-12/1.webp    ảnh WebP theo số ticket
   └─ run/                  ghi chú khi đang chạy: ai đang xem gì, AI nào đang lắng nghe. Không đưa vào git
```
</details>

<br>

# Lệnh

AI chạy các lệnh này, và bạn cũng có thể tự chạy; khi chạy từ terminal của bạn, lệnh được tính là do chính bạn thực hiện. `openticket` ở đây là cách viết tắt của `node <path-to-openticket>/src/cli/main.js`, và chạy `npm link` một lần trong kho mã sẽ cho bạn dùng tên ngắn này.

| Lệnh | Tác dụng |
|---|---|
| `openticket init [--sample] [--lang en] [--port <n>]` | Tạo bảng, cài skill, thiết lập xem trước và hook. `--lang en` tạo bảng tiếng Anh kèm skill tiếng Anh, còn `--port` đặt cổng của bảng |
| `openticket survey` | Gom nội dung từ tài liệu và lịch sử git của một dự án đang tiến hành, sẵn sàng để chuyển lên bảng |
| `openticket import --from drafts.json --dry-run` | Xem trước nhiều ticket nháp dưới dạng cây. Bỏ `--dry-run` để thêm tất cả một lần |
| `openticket serve` | Khởi động máy chủ cục bộ, mặc định ở `127.0.0.1:4519`. `--allow-delivery` cho phép nó chuyển sự kiện tới lệnh hoặc địa chỉ trong `openticket/config.local.json` |
| `openticket url` | In ra liên kết bảng của cuộc trò chuyện này, kết thúc bằng `?session=…` |
| `openticket list` · `show <id>` | Liệt kê ticket · hiện một ticket cùng bình luận. `list` lọc theo cột, người phụ trách, cấp, ticket cha hoặc sprint, và từ chối một giá trị mà bảng không có thay vì hiện một danh sách rỗng |
| `openticket new task "<title>" --parent T-10` | Tạo ticket |
| `openticket set <id> --due 2026-12-11` | Đổi các trường của ticket: ngày, người phụ trách, sprint, tóm tắt và nhiều trường khác |
| `openticket move <id> review` | Chuyển thẻ sang cột khác. `review` là cột Review |
| `openticket config` | Xem và đổi thiết lập của bảng: các cột, tên cấp, ngôn ngữ, cách duyệt việc đã xong, v.v. |
| `openticket people` | Xem, thêm, đổi tên hoặc xóa vai trò AI, ghi lại vai trò làm gì và làm theo agent hoặc skill nào, hoặc để cuộc trò chuyện của vai trò khác đảm nhận thay một vai trò |
| `openticket sprint` | Xem, thêm, đổi hoặc xóa sprint |
| `openticket comment <id> "<text>" --ask --to me` | Bình luận dạng câu hỏi với `--ask` hoặc dạng ghi chú với `--note` |
| `openticket attach <id> shot.png` | Đính kèm ảnh. PNG được chuyển sang WebP và thu nhỏ cho vừa giới hạn kích thước |
| `openticket doctor` | Kiểm tra bảng: cấu trúc tệp, ticket cha, cấp và ngày, ảnh không phải WebP, tệp vượt giới hạn |
| `openticket webp shot.png` · `webp --all` | Chuyển một ảnh PNG sang WebP, đặt cạnh bản gốc · chuyển mọi ảnh PNG cũ trên bảng sang WebP |
| `openticket turn --as me` | Những gì đang chờ bạn |
| `openticket draw board --format md` | Vẽ bảng cho cửa sổ chat |
| `openticket wait --as <role>` | Chờ một lần cho đến khi có chuyện xảy ra. AI dùng lệnh này |

Toàn bộ lệnh và kết quả đầu ra: [skills/openticket/en/references/commands.md](../../skills/openticket/en/references/commands.md).

<br>

# Yêu cầu

Bạn cần Node 24 trở lên, git để lấy mã nguồn, và Claude Code cho phía AI. Bản thân Open ticket không cần tài khoản, khóa API, Docker hay bất kỳ dịch vụ trả phí nào.

Hệ điều hành được hỗ trợ là macOS. Việc đánh thức một cuộc trò chuyện đang mở hoạt động với Claude Code, trong terminal hoặc trong ứng dụng Claude trên máy tính, và bất kỳ công cụ nào chạy được lệnh shell đều có thể đọc và ghi ticket.

<br>

# Lộ trình

- Cài đặt từ npm
- Kéo thẻ bằng cảm ứng
- Dùng chung một bảng trên nhiều máy tính
- Đánh thức cuộc trò chuyện trong các công cụ AI khác ngoài Claude Code

<br>

# Câu hỏi thường gặp

<details><summary>Tôi tự giao việc hay AI làm hết?</summary>

Cả hai đều được. Bạn có thể tạo thẻ bằng **+ Add a card** ở cuối cột To do rồi tự làm hoặc giao cho một vai trò AI, hoặc nói với AI trong cuộc trò chuyện để nó tạo thẻ và cập nhật tiến độ. Dù cách nào, việc cũng nằm trên cùng một bảng. Xem "Hai cách dùng" để biết chi tiết.
</details>

<details><summary>Chuyện gì xảy ra khi tôi chuyển một thẻ sang Doing?</summary>

Nếu một vai trò AI phụ trách thẻ và bạn chuyển thẻ từ To do sang đó, vai trò đó bắt đầu làm và ghi điều này trên thẻ. Dùng cách này để khởi động một thẻ AI còn đang chờ, chẳng hạn thẻ mà AI đã lên kế hoạch trước. Thẻ bạn giao bằng **Hand over** thì bắt đầu ngay mà không cần bước này. Chuyển thẻ từ Review sang Done là phê duyệt, còn chuyển ngược về Doing là trả lại kèm một dòng lý do bạn viết. Các lần chuyển khác chỉ để AI biết, và AI chỉ hỏi khi một lần chuyển khiến nó không chắc, chẳng hạn thẻ đang làm bị đưa về To do.
</details>

<details><summary>Tôi có cần tài khoản không?</summary>

Không. Open ticket không cần đăng ký và không có khóa nào, còn Claude Code thì vẫn cần đăng nhập riêng như thường lệ.
</details>

<details><summary>Dữ liệu của tôi nằm ở đâu?</summary>

Trong thư mục `openticket/` của dự án, dưới dạng các tệp Markdown và JSON cùng ảnh WebP. Open ticket không lưu gì ở nơi nào khác.
</details>

<details><summary>Sau <code>init</code> tôi sẽ thấy gì?</summary>

Một bảng trống với bốn cột giống như bản demo, chỉ có bạn và một vai trò AI. Sau đó, khi bạn nói "Mở bảng và bắt đầu lắng nghe" trong Claude Code, AI sẽ hỏi bạn muốn thiết lập các vai trò thế nào và thêm thẻ Getting started. Hãy nhờ AI đổi tên các cột hoặc đổi số lượng cột.
</details>

<details><summary>Đổi cổng thế nào?</summary>

Dùng `npm run demo -- --port 4600` cho bản demo và `openticket serve --port 4600` cho các trường hợp khác. Một bảng mới có thể đặt cổng ngay từ đầu bằng `openticket init --port 4600`. Nếu cổng đã bị chiếm, máy chủ chuyển sang cổng trống kế tiếp và in ra địa chỉ nhận được.
</details>

<details><summary>Dừng máy chủ thế nào?</summary>

Nếu bạn tự khởi động, hãy bấm Ctrl+C trong terminal của nó. Nếu AI khởi động, hãy nhờ AI tắt máy chủ, hoặc kết thúc tiến trình có `pid` ghi trong `openticket/run/server.json`.
</details>

<details><summary>Làm lại từ đầu hoặc gỡ bỏ thế nào?</summary>

Với bản demo, hãy xóa `demo/` rồi chạy lại `npm run demo`. Với dự án của bạn, hãy xóa `openticket/`, `.claude/skills/openticket/`, mục `openticket` trong `.claude/launch.json` và hook `hook.js` trong `.claude/settings.json`.
</details>

<details><summary>Sau khi cập nhật Open ticket thì tôi làm gì?</summary>

Cập nhật bằng `git pull` trong thư mục bạn đã clone, rồi:

1. Khởi động lại máy chủ của bảng, vì máy chủ đang chạy vẫn dùng mã cũ. Dừng nó như mô tả ở "Dừng máy chủ thế nào?" rồi khởi động lại, hoặc nhờ AI khởi động lại. Nếu bạn chạy Open ticket trên Linux, hãy làm bước này trước khi dùng lại bảng, vì các lệnh mới có thể không nhận ra những gì máy chủ cũ để trong `openticket/run/`.
2. Xóa `.claude/skills/openticket/` trong dự án và chạy lại `openticket init`. Việc này chép skill mới và giữ nguyên bảng cùng thiết lập của bạn.

Lần khởi động đầu tiên sau khi cập nhật có thể in một dòng cho biết `run/` đã được đặt lại. Ticket và bình luận vẫn như cũ. Những gì còn đang chờ một vai trò vẫn nằm trên bảng, nhưng tới AI chỉ dưới dạng một con số, không phải lời của bạn.
</details>

<details><summary>Có chạy nhiều bảng cùng lúc được không?</summary>

Được, mỗi dự án một bảng và một máy chủ. Máy chủ thứ hai trên cùng một bảng sẽ bị từ chối với thông báo "The server is already running", còn hai dự án xin cùng một cổng sẽ được xếp vào các cổng liền kề.
</details>

<details><summary>Nếu không có AI nào đang lắng nghe thì sao?</summary>

Những gì bạn làm vẫn được lưu và chờ vai trò mà nó hướng tới, còn bảng sẽ hiện **No AI listening** cho đến khi có một cuộc trò chuyện lắng nghe lại với vai trò đó.
</details>

<details><summary>Nhiều vai trò AI có làm việc cùng lúc được không?</summary>

Được. Có bốn cách thiết lập, và cách sau cần thiết lập nhiều hơn cách trước một chút:

1. Một AI: cuộc trò chuyện bạn đang mở đảm nhận tất cả. Bảng mới bắt đầu theo cách này, và với cách này bạn không cần vai trò.
2. Các vai trò do một cuộc trò chuyện đảm nhận thay: thêm các vai trò như "Thiết kế" và "Lập trình", rồi để cuộc trò chuyện bạn đang mở đảm nhận thay luôn công việc của chúng. Thẻ và bình luận được gửi tới một vai trò, và chính cuộc trò chuyện đó trả lời với tư cách vai trò ấy.
3. Một cuộc trò chuyện cho mỗi vai trò: mở một cuộc trò chuyện Claude Code cho mỗi vai trò và để nó lắng nghe với vai trò đó.
4. Một lệnh hoặc một địa chỉ web: khi không có cuộc trò chuyện nào đang lắng nghe cho một vai trò, một chương trình đặt trong `openticket/config.local.json` sẽ nhận sự kiện của vai trò đó, sau khi bạn cho phép lúc khởi động máy chủ.

Bạn thêm, đổi tên hoặc xóa vai trò bằng cách nhờ AI, trên màn hình thiết lập bảng hoặc bằng `openticket people`. Một vai trò chỉ là một nhãn tên trên bảng: nó chỉ nhận việc khi có cuộc trò chuyện lắng nghe với vai trò đó, hoặc khi cuộc trò chuyện của vai trò khác đảm nhận thay nó. Open ticket không bao giờ tự mở cuộc trò chuyện. Bốn vai trò của bảng demo, gồm người lập kế hoạch, lập trình viên frontend, lập trình viên backend và người rà soát pháp lý, đều là nội dung hư cấu dựng cho bản demo.

Một vai trò cũng có thể có một dòng ghi chú về những gì nó làm và tên của agent hoặc skill mà nó làm theo, tức là một trong các agent, skill hoặc lệnh tùy chỉnh Claude Code của bạn, chẳng hạn `researcher-agent`. Hãy nhờ AI đặt chúng, hoặc dùng `openticket people about` và `openticket people harness`. Theo skill Open ticket, một cuộc trò chuyện bắt đầu lắng nghe với vai trò đó sẽ tìm agent hoặc skill ấy trên máy tính của bạn, cho bạn biết nó theo tệp nào và làm việc theo tệp đó, hoặc cho bạn biết nó không tìm thấy. Một cuộc trò chuyện bạn đã mở kèm agent hoặc skill riêng sẽ giữ cái đó, và những gì bạn nói trong cuộc trò chuyện được ưu tiên hơn. Open ticket chỉ lưu tên và ghi chú, không bao giờ lưu bản thân agent hay skill. Trong các công cụ AI khác ngoài Claude Code, việc nạp nó tùy thuộc vào công cụ đó. Một chương trình nhận sự kiện qua lệnh hoặc địa chỉ sẽ thấy cả hai giá trị trong JSON và nên coi chúng là dữ liệu đến từ bảng.
</details>

<details><summary>Có nhập từ Notion hoặc Jira được không?</summary>

Chưa được.
</details>

<details><summary>Có dùng được với công cụ AI khác ngoài Claude không?</summary>

Lệnh ticket là lệnh shell bình thường, nên bất kỳ công cụ nào chạy được lệnh shell đều đọc và ghi ticket được. Đánh thức cuộc trò chuyện đang mở được hỗ trợ trong Claude Code.
</details>

<br>

# Tài liệu

Đặc tả bên dưới được viết bằng tiếng Hàn.

| Tôi muốn | Đọc |
|---|---|
| Hiểu các thư mục, tệp và định dạng dữ liệu | [docs/specs/data-spec.md](../../docs/specs/data-spec.md) |
| Xem AI được dặn làm gì | [skills/openticket/en/SKILL.md](../../skills/openticket/en/SKILL.md) |

<br>

# Đóng góp

[Đặc tả](../../docs/specs/data-spec.md) quy định các tệp và thông điệp mà màn hình, máy chủ và các lệnh dùng chung, nên mọi thay đổi bắt đầu từ đó, rồi đến bài kiểm thử, và chỉ sau đó mới đến mã. Hãy chạy `npm test` trước khi gửi bất cứ thứ gì, và vui lòng đừng thêm thư viện phụ thuộc: Open ticket không có thư viện phụ thuộc nào và sẽ được giữ như vậy.

<br>

# Người đóng góp

[![Người đóng góp](https://contrib.rocks/image?repo=scv-c/openticket)](https://github.com/scv-c/openticket/graphs/contributors)

<br>

# Giấy phép

Copyright © 2026 scv-c

Apache-2.0

<br>

# Phông chữ

Giao diện dùng [Pretendard 1.3.9](https://github.com/orioncactus/pretendard).
Copyright (c) 2021 Kil Hyung-jin, with Reserved Font Name 'Pretendard'.
Các tệp phông chữ trong `web/fonts/` được cấp phép theo SIL Open Font License 1.1, và văn bản giấy phép nằm ở `web/fonts/LICENSE.txt`. Giấy phép mã nguồn của dự án này không áp dụng cho chúng.
