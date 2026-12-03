<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../docs/design/icon/mark/lockup-horizontal-dark.svg">
    <img src="../../docs/design/icon/mark/lockup-horizontal.svg" alt="Open ticket" height="40">
  </picture>
</p>

[English](../../README.md) · [简体中文](README_zh-Hans.md) · [繁體中文](README_zh-Hant.md) · [Español](README_es.md) · [Français](README_fr.md) · [Bahasa Indonesia](README_id.md) · [日本語](README_ja.md) · [한국어](README_ko.md) · [Русский](README_ru.md) · **Tiếng Việt** <!-- synced with README.md blob ff96eea59813ae06f8ea35e035d191b8c7a94b0b -->

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](../../LICENSE) [![Node 24 or newer](https://img.shields.io/badge/node-%3E%3D24-339933)](../../package.json) [![Tests](https://github.com/scv-c/openticket/actions/workflows/test.yml/badge.svg)](https://github.com/scv-c/openticket/actions/workflows/test.yml)

> Open ticket, Manage projects with AI!

Open ticket là một bảng công việc mà bạn và AI cùng nhìn vào, trong khung xem trước của ứng dụng Claude dành cho máy tính hoặc trong trình duyệt của bạn. Những gì bạn làm trên bảng, như viết bình luận, di chuyển thẻ hay đổi hạn chót, đều được gửi tới cuộc trò chuyện với AI mà bạn **đã mở sẵn**, chỉ trong chưa đầy một giây, miễn là cuộc trò chuyện đó đang lắng nghe. AI làm việc trên bảng bằng cách gọi các lệnh được mô tả trong tệp skill của nó, và kết quả hiện ngay trên màn hình của bạn. Mỗi ticket là một tệp văn bản thuần nằm trong chính dự án của bạn.

<p align="center"><img src="../../docs/images/how-it-works.svg" width="560" alt="Một vòng: thao tác của bạn trên bảng đi qua máy chủ cục bộ tới cuộc trò chuyện AI mà nó hướng tới, AI trả lời bằng một lệnh và kết quả hiện ngay trên bảng, còn mỗi ticket vẫn là một tệp văn bản thuần trong dự án của bạn"></p>

**Ticket và lịch sử của bạn là các tệp văn bản thuần nằm trên chính máy tính của bạn.** Không tài khoản, không đám mây, không theo dõi, và Open ticket chỉ cần Node để chạy, không có gói nào phải cài thêm. Máy chủ của nó chỉ lắng nghe trên `127.0.0.1` và không tự gửi gì ra ngoài. Nó chỉ chuyển sự kiện tới lệnh hoặc địa chỉ đặt trong `openticket/config.local.json` khi bạn khởi động nó bằng `openticket serve --allow-delivery` hoặc đặt `OPENTICKET_ALLOW_DELIVERY=1`, nên lệnh nằm trong thư mục bảng mà người khác đưa cho bạn sẽ không bao giờ tự chạy. Các màn hình cũng không bao giờ kết nối ra internet, và phông chữ đi kèm luôn trong mã nguồn. Khi AI của bạn đọc bảng, những gì nó đọc sẽ được gửi tới dịch vụ AI bạn đang dùng, như phần còn lại của cuộc trò chuyện đó.

![Bảng: bốn cột thẻ. Thẻ bạn đang xem có viền xanh dương, thẻ mà AI trong vai lập trình viên phía máy chủ đang xem có viền xanh lá](../../docs/images/board.png)

## Bắt đầu nhanh

Bạn cần Node 24 trở lên.

```bash
git clone https://github.com/scv-c/openticket
cd openticket
npm run demo
```

**Hãy để terminal này tiếp tục chạy.** Đây là máy chủ của bảng, và Ctrl+C sẽ dừng nó. Mở <http://127.0.0.1:4519>. **Thành công** nếu bạn thấy sáu thẻ trong bốn cột "할 일", "진행 중", "확인 필요" và "끝남", nghĩa là cần làm, đang làm, chờ xem lại và xong.

### Kết nối AI của bạn

1. Mở terminal **thứ hai** và khởi động Claude Code trong thư mục demo mà `npm run demo` đã tạo: `cd openticket/demo`, rồi `claude`. Nếu dùng ứng dụng Claude trên máy tính, hãy mở thư mục `demo` thay vào đó.
2. Dán dòng này. Lắng nghe nghĩa là AI giữ một lệnh chạy nền để chờ những gì xảy ra trên bảng.

   ```
   Mở bảng và bắt đầu lắng nghe với vai trò người lập kế hoạch
   ```

3. AI làm theo tệp skill mà bản demo đã đặt sẵn trong thư mục. Máy chủ đang chạy rồi nên AI kết nối vào đó thay vì khởi động máy chủ khác, bắt đầu lắng nghe và gửi cho bạn một liên kết kết thúc bằng `?session=…`. Một phiên là một cuộc trò chuyện AI đang mở, và liên kết này gắn màn hình của bạn với cuộc trò chuyện đó.
   - Trong ứng dụng Claude trên máy tính, khung xem trước sẽ tự mở liên kết cho bạn.
   - Trong terminal, hãy dán liên kết vào thanh địa chỉ của trình duyệt. Nếu lỡ mất liên kết, hãy nhờ AI chạy lại `openticket url`.
4. Trên thẻ T-12 "로그인 화면 기획", bấm vào biểu tượng ghim để bình luận, chọn "기획자에게 묻기" để hỏi người lập kế hoạch, rồi gửi `Rút ngắn chữ trên nút giúp tôi nhé`. Chỉ trong chưa đầy một giây, cuộc trò chuyện sẽ được đánh thức, rồi trả lời ngay trên thẻ đó.

**Thành công** nếu góc trên bên phải của bảng hiện "AI가 듣는 중", nghĩa là đang có AI lắng nghe, và câu trả lời xuất hiện bên dưới bình luận của bạn.

Bị kẹt? Mở Claude Code hoặc một agent lập trình khác ở thư mục gốc của `openticket` đã clone về, rồi dán:

```
Đọc docs/readme/README_vi.md và skills/openticket/SKILL.md, chạy bản demo Open ticket, tự kết nối bằng skill rồi cho tôi biết cần bấm vào đâu.
```

Bản gốc của skill nằm ở `skills/openticket/`. `init` và bản demo sao chép nó vào `.claude/skills/openticket/` của từng dự án, nơi Claude Code tìm skill.

## Một vòng diễn ra thế nào

```
bạn thao tác trên màn hình → máy chủ ghi lại → cuộc trò chuyện AI đang mở của bạn được đánh thức → AI trả lời bằng một lệnh → bạn thấy kết quả trên màn hình
```

- Khi bắt đầu lắng nghe, AI để `openticket wait` chạy nền. Khi bạn làm gì đó, máy chủ kết thúc lệnh này bằng một dòng cho biết chuyện gì đã xảy ra, và Claude Code đánh thức cuộc trò chuyện vì lệnh chạy nền của nó đã xong.
- Giữa bảng và cuộc trò chuyện của bạn không có đám mây hay connector MCP nào. Open ticket cố ý không dùng MCP, vì điều quan trọng nhất là thao tác của bạn trên màn hình đến được AI, mà MCP không cho máy chủ cách nào để đánh thức cuộc trò chuyện đang mở hay bắt đầu cuộc trò chuyện mới. Máy chủ của Open ticket lưu mọi sự kiện theo thứ tự, nên một AI ngừng lắng nghe một lúc sẽ đọc được những gì đã bỏ lỡ ngay khi lắng nghe lại.
- Những thay đổi do chính AI tạo ra không đánh thức ai cả, nên các AI không thể kích hoạt lẫn nhau thành vòng lặp.

## Vì sao chúng tôi làm ra nó

- **Đến đúng cuộc trò chuyện bạn đã mở**, thay vì khởi động một agent mới cho mỗi thẻ.
- **Không chỉ là di chuyển thẻ.** Bình luận, đổi ngày, lựa chọn và phê duyệt đều đến được cuộc trò chuyện.
- **Bạn chỉ vào, nó hiểu "cái này".** Bạn và AI đều thấy bên kia đang xem thẻ nào, nên câu "dời cái này sang thứ Sáu" dùng được ngay.
- **"Lượt của tôi" cho biết cần làm gì.** Nhãn "내 차례" ở trên cùng màn hình mở ra những việc đang chờ bạn: chọn và trả lời, cùng phê duyệt nếu bạn tự duyệt việc đã xong.
- **Ticket là tệp.** Markdown trong `openticket/tickets/` và ảnh WebP trong `openticket/images/` vẫn đọc được mà không cần ứng dụng.
- **Ảnh chụp màn hình nhẹ, không cần cài gì.** Open ticket tự chuyển ảnh PNG được dán hoặc đính kèm sang WebP, thường nhỏ hơn một nửa kích thước gốc, và thu nhỏ ảnh nào sẽ vượt quá 1 MB. Ảnh WebP trong giới hạn được giữ nguyên, còn các định dạng khác như JPEG sẽ bị từ chối kèm lý do.
- **Nhỏ và nhanh.** Không phụ thuộc thư viện nào, và một thao tác trên màn hình được gửi tới cuộc trò chuyện đang mở trong chưa đầy một giây.

## Bốn màn hình

| Màn hình | Bạn thấy gì | |
|---|---|---|
| Bảng `/` | Thẻ theo từng cột. "Lượt của tôi" cho phép chọn, phê duyệt và trả lời ngay tại chỗ | <img src="../../docs/images/turn.png" width="320" alt="Khung Lượt của tôi mở trên bảng"> |
| Ticket `/detail.html?id=T-12` | Tổng quan, các bước, những gì đã và chưa kiểm tra, quyết định cần đưa ra, hình ảnh, bình luận | <img src="../../docs/images/detail.png" width="320" alt="Chi tiết ticket"> |
| Lịch trình `/gantt.html` | Thanh thời gian từ cột mốc xuống từng task, chỉ để xem | <img src="../../docs/images/gantt.png" width="320" alt="Lịch trình"> |
| Thành viên `/people.html` | Từng người và từng vai trò AI cùng các thẻ của họ, và AI đó có đang lắng nghe không | <img src="../../docs/images/people.png" width="320" alt="Thành viên"> |

## Nói với AI như thế này

| Bạn nói | Điều gì xảy ra |
|---|---|
| "Mở bảng và bắt đầu lắng nghe" | Khởi động máy chủ nếu cần, mở bảng và tiếp tục lắng nghe |
| "Dời cái này sang thứ Sáu" | Đọc thẻ bạn đang xem, dời hạn chót của nó và cho bạn biết ngày nào của ticket cha đã dời theo |
| "Có gì đến lượt tôi không?" | Liệt kê những gì đang chờ bạn: chọn, phê duyệt, trả lời |
| "Cho tôi xem bảng" | Vẽ bảng ngay trong khung chat, theo dạng mà khung chat hiển thị được |
| "Tạo một task cho câu thông báo lỗi dưới T-10" | Tạo ticket dưới đúng ticket cha |
| "Kiểm tra bảng" | Liệt kê những gì sai: tệp hỏng, ticket cha và ngày vi phạm quy tắc, ảnh không phải WebP, tệp vượt giới hạn kích thước |
| "Thêm cột QA" | Thêm hoặc đổi tên cột trên bảng. Một bảng có từ ba đến bảy cột |
| "Việc đã xong để tôi tự duyệt" | Việc đã xong sẽ chờ bạn duyệt ở cột chờ xem lại. Nói "Tự động đóng việc đã xong" để quay lại như cũ |
| Bình luận trên thẻ để hỏi AI | AI trả lời ngay trên thẻ đó, không phải trong khung chat |

Khi một thay đổi cũng sẽ rút ngắn các ticket khác, AI sẽ hỏi bạn trước, ví dụ: "Dời hạn chót của T-10 sang ngày 8/12 sẽ rút ngắn luôn task T-13 bên dưới từ ngày 10/12 xuống 8/12. Tiếp tục nhé?"

## Dùng trong dự án của bạn

```bash
cd my-project
node <path-to-openticket>/src/cli/main.js init
```

`init` cài bốn thứ và không bao giờ ghi đè những gì đã có, nên chạy lại cũng an toàn:

- `openticket/`, thư mục của bảng
- `.claude/skills/openticket/`, tệp skill mà AI làm theo
- một mục `openticket` trong `.claude/launch.json`, giúp ứng dụng Claude trên máy tính mở bảng trong khung xem trước. Các mục khác giữ nguyên
- một hook trong `.claude/settings.json`. Mỗi lần bạn nói, AI cũng nhận được quy tắc của bảng và trạng thái hiện tại, nên việc bạn giao sẽ được ghi thành ticket kèm tiến độ, và khi xong thì có bằng chứng để xem lại. Các thiết lập khác giữ nguyên

Tắt bớt từng phần bằng `--no-skill`, `--no-preview` hoặc `--no-hook`, và thêm ticket mẫu bằng `--sample`.

**Dự án đã đi được một chặng dài?** Hãy nói với AI "Chuyển những gì chúng ta đã làm đến giờ lên bảng". AI đọc tài liệu và lịch sử git của bạn bằng `openticket survey`, cho xem một cây bản nháp gồm việc đã xong, việc đang làm và việc tiếp theo, rồi khi bạn đồng ý thì thêm tất cả một lần bằng `openticket import`. Các tệp trong dự án chỉ được đọc, không bao giờ bị thay đổi. Sau đó, mở Claude Code trong dự án ấy và nói "Mở bảng và bắt đầu lắng nghe". Muốn dùng skill mới hơn về sau, hãy xóa `.claude/skills/openticket/` rồi chạy lại `init`.

**Git:** `openticket/run/` và `openticket/config.local.json` nằm ngoài git, vì `.gitignore` riêng của thư mục bảng đã loại chúng ra. Bạn có thể commit thiết lập, ticket, bình luận, ảnh và lịch sử nếu muốn. Open ticket không bao giờ commit hay push thay bạn; nó chỉ đọc lịch sử git cho `openticket survey`.

**Ảnh và kiểm tra bảng:** Ảnh dán trên màn hình hoặc đính kèm bằng `openticket attach` được lưu dưới dạng WebP. Open ticket tự chuyển đổi tệp PNG và thu nhỏ tệp vượt giới hạn 1 MB cho vừa, còn JPEG, GIF hay ảnh WebP vượt giới hạn sẽ bị từ chối kèm lý do. Cứ sau 10 thay đổi, máy chủ kiểm tra bảng và báo cho màn hình cùng AI đang lắng nghe khi có gì sai. `openticket doctor` chạy cùng phép kiểm tra đó bất cứ khi nào bạn muốn, còn `openticket webp --all` chuyển một lần toàn bộ ảnh PNG cũ trên bảng sang WebP. Cả hai con số nằm trong `openticket/config.json`: số lần sửa là `check.everyEdits`, đặt bằng 0 thì tắt kiểm tra; giới hạn kích thước là `content.maxBytes`.

<details>
<summary>Cấu trúc thư mục</summary>

```
my-project/
├─ .claude/
│  ├─ skills/openticket/   skill, do init sao chép vào
│  ├─ launch.json          thiết lập xem trước, init thêm mục openticket
│  └─ settings.json        thiết lập hook, init thêm một hook
└─ openticket/              mọi thứ của bảng đều ở đây
   ├─ config.json           cấp, cột, thành viên, cảnh báo nào cần hỏi, cách duyệt việc đã xong, kiểm tra bảng, giới hạn kích thước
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

## Ba quy tắc nên biết

- **Các cấp** đi theo thứ tự cột mốc › epic › feature › task: một mục tiêu có ngày đích như lần phát hành đầu tiên, một khối lớn như tài khoản, một tính năng như đăng nhập, và một phần việc như bản kế hoạch màn hình đăng nhập. Task không thể chứa ticket khác.
- **Ngày.** Khoảng ngày của ticket cha luôn bao trọn các ticket con. Kéo dài ticket con thì ticket cha cũng dài ra theo. Khi chỉnh sửa của bạn sẽ làm đổi ngày của ticket khác, màn hình sẽ cảnh báo trước.
- **Con người quyết định, việc đã xong tự đóng.** Khi AI nộp việc kèm bằng chứng, thẻ chuyển thẳng sang cột xong và bạn được báo rằng việc đó vừa hoàn thành. Phần đến lượt bạn là chọn giữa các phương án và trả lời câu hỏi; việc còn chờ những điều đó sẽ nằm lại ở cột chờ xem lại. AI trình bày các phương án kèm rủi ro và đề xuất, và chỉ ghi lại lựa chọn mà bạn nói ra rõ ràng. Nếu bạn muốn tự duyệt từng việc đã xong, hãy nói với AI, khi đó việc cần duyệt cũng sẽ vào "Lượt của tôi". Bảng demo được thiết lập như vậy ngay từ đầu, nên T-15 đang chờ bạn duyệt ở đó.

## Lệnh

`openticket` chạy dưới dạng `node <path-to-openticket>/src/cli/main.js`. Chạy `npm link` một lần trong kho mã để gọi bằng tên ngắn.

| Lệnh | Tác dụng |
|---|---|
| `openticket init [--sample]` | Tạo bảng, cài skill, thiết lập xem trước và hook |
| `openticket survey` | Đọc tài liệu và lịch sử git của dự án đang làm, gom lại để chuyển lên bảng |
| `openticket import --from drafts.json --dry-run` | Xem trước nhiều ticket nháp dưới dạng cây. Bỏ `--dry-run` để thêm tất cả một lần |
| `openticket serve` | Khởi động máy chủ cục bộ, mặc định ở `127.0.0.1:4519`. Thêm `--allow-delivery` để nó chuyển sự kiện tới lệnh hoặc địa chỉ trong `openticket/config.local.json` |
| `openticket list` · `show <id>` | Liệt kê ticket · hiện một ticket cùng bình luận |
| `openticket new task "<title>" --parent T-10` | Tạo ticket |
| `openticket set <id> --due 2026-12-11` | Đổi các trường: ngày, người phụ trách, tóm tắt và hơn thế |
| `openticket move <id> review` | Chuyển thẻ sang cột khác |
| `openticket config` | Xem và đổi các cột của bảng cùng cách duyệt việc đã xong |
| `openticket people` | Xem, thêm, đổi tên hoặc xóa vai trò AI, hoặc giao tin nhắn của một vai trò cho cuộc trò chuyện của vai trò khác |
| `openticket comment <id> "<text>" --ask --to me` | Bình luận dạng câu hỏi với `--ask` hoặc dạng ghi chú với `--note` |
| `openticket attach <id> shot.png` | Đính kèm ảnh. PNG được chuyển sang WebP và thu nhỏ cho vừa giới hạn kích thước |
| `openticket doctor` | Kiểm tra bảng: định dạng tệp, ticket cha, cấp và ngày, ảnh không phải WebP, tệp vượt giới hạn |
| `openticket webp shot.png` · `webp --all` | Chuyển một ảnh PNG sang WebP, đặt cạnh bản gốc · chuyển mọi ảnh PNG cũ trên bảng sang WebP |
| `openticket turn --as me` | Những gì đang chờ bạn |
| `openticket draw board --format md` | Vẽ bảng cho cửa sổ chat |
| `openticket wait --as <role>` | Chờ một lần cho đến khi có chuyện xảy ra. AI dùng lệnh này |

Toàn bộ lệnh và kết quả đầu ra: [skills/openticket/references/commands.md](../../skills/openticket/references/commands.md).

## Yêu cầu

Node 24 trở lên, git để lấy mã nguồn, và Claude Code cho phía AI. Bản thân Open ticket không cần tài khoản, khóa API, Docker hay dịch vụ trả phí.

## Môi trường được hỗ trợ

- macOS với Node 24 trở lên
- Đánh thức cuộc trò chuyện đang mở: Claude Code, trong terminal hoặc trong ứng dụng Claude trên máy tính
- Đọc và ghi ticket: bất kỳ công cụ nào chạy được lệnh shell

## Lộ trình

- Cài đặt từ npm
- Kéo thẻ bằng cảm ứng
- Dùng chung một bảng trên nhiều máy tính
- Giao diện tiếng Anh
- Đánh thức cuộc trò chuyện trong các công cụ AI khác ngoài Claude Code

## Câu hỏi thường gặp

<details><summary>Tôi có cần tài khoản không?</summary>

Không. Open ticket không cần đăng ký, cũng không cần khóa API. Claude Code vẫn cần đăng nhập riêng như thường lệ.
</details>

<details><summary>Dữ liệu của tôi nằm ở đâu?</summary>

Trong thư mục `openticket/` của dự án: các tệp Markdown và JSON, cùng ảnh WebP. Open ticket không lưu gì ở nơi nào khác, còn những gì AI của bạn đọc từ bảng sẽ được gửi tới dịch vụ AI bạn đang dùng cùng với cuộc trò chuyện đó.
</details>

<details><summary>Sau <code>init</code> tôi sẽ thấy gì?</summary>

Một bảng trống với bốn cột "할 일", "진행 중", "확인 필요" và "끝남", nghĩa là cần làm, đang làm, chờ xem lại và xong. Hãy nhờ AI đổi tên hoặc đổi số lượng cột. Tạo ticket đầu tiên bằng cách nói với AI "tạo một ticket", hoặc bằng `openticket new task "<title>"`.
</details>

<details><summary>Đổi cổng thế nào?</summary>

`npm run demo -- --port 4600` cho bản demo, `openticket serve --port 4600` cho các trường hợp khác. Nếu cổng đã bị chiếm, máy chủ chuyển sang cổng trống kế tiếp và in ra địa chỉ nhận được.
</details>

<details><summary>Dừng máy chủ thế nào?</summary>

Nếu bạn tự khởi động, hãy bấm Ctrl+C trong terminal của nó. Nếu AI khởi động, hãy nhờ AI tắt máy chủ, hoặc kết thúc tiến trình có `pid` ghi trong `openticket/run/server.json`.
</details>

<details><summary>Làm lại từ đầu hoặc gỡ bỏ thế nào?</summary>

Bản demo: xóa `demo/` rồi chạy lại `npm run demo`. Dự án của bạn: xóa `openticket/`, `.claude/skills/openticket/`, mục `openticket` trong `.claude/launch.json` và hook `hook.js` trong `.claude/settings.json`.
</details>

<details><summary>Có chạy nhiều bảng cùng lúc được không?</summary>

Được, mỗi dự án một bảng và một máy chủ. Máy chủ thứ hai trên cùng một bảng sẽ bị từ chối với thông báo "서버가 이미 떠 있음", nghĩa là máy chủ đã chạy rồi. Hai dự án xin cùng một cổng sẽ được xếp vào các cổng liền kề.
</details>

<details><summary>Nếu không có AI nào đang lắng nghe thì sao?</summary>

Các thao tác của bạn vẫn được lưu, và bảng hiện "듣는 AI 없음", nghĩa là không có AI nào đang lắng nghe. Những thao tác đó sẽ chờ vai trò mà chúng hướng tới, và cuộc trò chuyện bắt đầu lắng nghe với vai trò đó, kể cả cuộc trò chuyện mới, sẽ nhận ngay.
</details>

<details><summary>Nhiều vai trò AI có làm việc cùng lúc được không?</summary>

Được. Bảng mới bắt đầu với bạn và một vai trò AI. Thêm vai trò bằng `openticket people add`, và nếu một vai trò không cần cuộc trò chuyện riêng, hãy giao tin nhắn của nó cho cuộc trò chuyện của vai trò khác bằng `openticket people host`. Mỗi cuộc trò chuyện lắng nghe với tư cách một vai trò và nhận những gì gửi cho vai trò đó. Bảng demo có sẵn bốn vai trò: người lập kế hoạch, lập trình viên web, lập trình viên phía máy chủ và người rà soát pháp lý.
</details>

<details><summary>Có nhập từ Notion hoặc Jira được không?</summary>

Chưa được.
</details>

<details><summary>Có dùng được với công cụ AI khác ngoài Claude không?</summary>

Lệnh ticket là lệnh shell bình thường, nên bất kỳ công cụ nào chạy được lệnh shell đều đọc và ghi ticket được. Đánh thức cuộc trò chuyện đang mở được hỗ trợ trong Claude Code.
</details>

## Tài liệu

Các tài liệu bên dưới được viết bằng tiếng Hàn.

| Tôi muốn | Đọc |
|---|---|
| Hiểu các thư mục, tệp và định dạng dữ liệu | [docs/specs/data-spec.md](../../docs/specs/data-spec.md) |
| Xem AI được dặn làm gì | [skills/openticket/SKILL.md](../../skills/openticket/SKILL.md) |

## Đóng góp

Hãy sửa [đặc tả](../../docs/specs/data-spec.md) trước, rồi đến bài kiểm thử, rồi mới đến mã. Chạy `npm test` trước khi gửi bất cứ thứ gì, và vui lòng đừng thêm thư viện phụ thuộc.

## Người đóng góp

[![Người đóng góp](https://contrib.rocks/image?repo=scv-c/openticket)](https://github.com/scv-c/openticket/graphs/contributors)

## Giấy phép

Copyright © 2026 scv-c

Apache-2.0

## Phông chữ

Giao diện dùng [Pretendard 1.3.9](https://github.com/orioncactus/pretendard).
Copyright (c) 2021 Kil Hyung-jin, with Reserved Font Name 'Pretendard'.
Các tệp phông chữ trong `web/fonts/` được cấp phép theo SIL Open Font License 1.1, và văn bản giấy phép nằm ở `web/fonts/LICENSE.txt`. Giấy phép mã nguồn của dự án này không áp dụng cho chúng.
