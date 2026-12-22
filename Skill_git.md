# Kỹ năng và Hướng dẫn sử dụng Git

Tài liệu tổng hợp các khái niệm cốt lõi, bộ lệnh thường dùng, quy trình làm việc nhóm (phù hợp với cấu trúc nhánh `main` / `develop` của dự án) và các kỹ năng xử lý tình huống khi sử dụng Git.

---

## 1. Hiểu đúng 4 vùng làm việc của Git

Trước khi nhớ lệnh, hãy nắm vững 4 trạng thái/vùng dữ liệu trong Git:

1. **Working Directory (Thư mục làm việc):** Nơi bạn trực tiếp chỉnh sửa code.
2. **Staging Area / Index (Vùng chờ):** Nơi chọn lọc những thay đổi chuẩn bị đưa vào commit (`git add`).
3. **Local Repository (Kho lưu trữ cục bộ):** Nơi lưu lịch sử các commit trên máy bạn (`git commit`).
4. **Remote Repository (Kho lưu trữ từ xa, vd: GitHub):** Nơi đồng bộ code giữa các thành viên (`git push`, `git pull`).

```text
Working Directory ──(git add)──▶ Staging Area ──(git commit)──▶ Local Repo ──(git push)──▶ Remote Repo
```

---

## 2. Thiết lập ban đầu (Chỉ làm 1 lần trên máy)

```bash
# Khai báo tên và email gắn với mỗi commit
git config --global user.name "Ten Cua Ban"
git config --global user.email "email@example.com"

# Đặt tên nhánh mặc định là main khi init repo mới
git config --global init.defaultBranch main

# Kiểm tra lại cấu hình hiện tại
git config --list
```

> **Mẹo:** Luôn kiểm tra file `.gitignore` trước khi commit để tránh đẩy nhầm file nhạy cảm (`.env`, API key) hoặc thư mục nặng (`node_modules/`, `dist/`, `.DS_Store`).

---

## 3. Bộ lệnh làm việc hằng ngày (Daily Workflow)

### Kiểm tra trạng thái & thay đổi
```bash
git status              # Xem file nào đã sửa, đã add, hay chưa theo dõi
git diff                # Xem chi tiết thay đổi chưa được git add
git diff --staged       # Xem chi tiết thay đổi đã được git add
```

### Lưu thay đổi (Add & Commit)
```bash
git add <ten-file>      # Đưa 1 file cụ thể vào Staging Area
git add .               # Đưa toàn bộ file thay đổi trong thư mục hiện tại vào Staging Area

git commit -m "feat: them chuc nang dang nhap"
```

#### Quy ước viết Commit Message (Conventional Commits)
Giúp lịch sử dự án rõ ràng, dễ tra cứu:
- `feat:` Thêm tính năng mới (`feat: add member attendance API`)
- `fix:` Sửa lỗi (`fix: resolve belt promotion date validation`)
- `docs:` Cập nhật tài liệu (`docs: update Skill_git.md`)
- `style:` Sửa format code, không đổi logic (`style: format auth controller`)
- `refactor:` Tối ưu/tái cấu trúc code (`refactor: extract fee calculation helper`)
- `chore:` Việc vặt, cấu hình, thư viện (`chore: update dependencies`)

### Đồng bộ với Remote
```bash
git fetch               # Tải thông tin cập nhật từ remote về (chưa gộp vào code hiện tại)
git pull origin develop # Tải và gộp code mới nhất từ nhánh develop về máy
git push origin <ten-nhanh> # Đẩy nhánh hiện tại lên remote
```

---

## 4. Quản lý nhánh (Branching & Merging)

Dự án hiện có 2 nhánh chính là `main` và `develop`. Quy tắc chung: **không code trực tiếp trên `main`**, mọi tính năng mới nên tách nhánh từ `develop`.

### Quy ước đặt tên nhánh gợi ý
- `feature/<ten-tinh-nang>`: Phát triển tính năng mới (vd: `feature/quan-ly-vo-sinh`)
- `fix/<ten-loi>`: Sửa lỗi phát sinh trên `develop` (vd: `fix/loi-tinh-hoc-phi`)
- `hotfix/<ten-loi>`: Sửa lỗi khẩn cấp từ `main`

### Các lệnh thao tác nhánh
```bash
git branch                      # Xem danh sách nhánh local (* là nhánh đang đứng)
git branch -a                   # Xem cả nhánh local và remote

# Tạo nhánh mới từ develop và chuyển sang nhánh đó
git switch develop
git pull origin develop
git switch -c feature/quan-ly-vo-sinh

# Chuyển qua lại giữa các nhánh
git switch develop

# Xoá nhánh local sau khi đã merge xong
git branch -d feature/quan-ly-vo-sinh
```
*(Lưu ý: `git switch` là lệnh mới thay cho `git checkout` khi chuyển nhánh để tránh nhầm lẫn, nhưng `git checkout -b <nhanh>` vẫn hoạt động tương tự).*

### Merge vs Rebase
- **`git merge <nhanh>`:** Gộp lịch sử 2 nhánh, giữ nguyên toàn bộ commit và tạo 1 merge commit (an toàn cho nhánh làm việc chung).
- **`git rebase <nhanh>`:** Chép lại các commit của nhánh hiện tại lên đầu nhánh đích giúp lịch sử thẳng hàng, sạch sẽ.
  > **Nguyên tắc vàng:** **Không bao giờ** `rebase` nhánh đã push lên và có người khác đang dùng chung (như `main`, `develop`). Chỉ `rebase` trên nhánh cá nhân của bạn.

### Xử lý xung đột (Merge Conflict)
Khi 2 người sửa cùng một đoạn code, Git sẽ báo conflict và đánh dấu trong file:
```text
<<<<<<< HEAD
Code ở nhánh hiện tại của bạn
=======
Code ở nhánh đang được merge vào
>>>>>>> feature/ten-nhanh
```
**Cách xử lý:**
1. Mở file bị conflict (VS Code hỗ trợ nút *Accept Current / Incoming / Both*).
2. Chọn hoặc chỉnh sửa lại đoạn code đúng nhất, **xoá sạch các dòng `<<<<<<<`, `=======`, `>>>>>>>`**.
3. Chạy test kiểm tra code không bị lỗi.
4. Hoàn tất merge:
   ```bash
   git add .
   git commit -m "merge: resolve conflict with develop"
   ```

---

## 5. Kỹ năng xử lý tình huống & Hoàn tác (Undo)

### Cất tạm code đang làm dở (`git stash`)
Khi đang code dở nhưng cần chuyển gấp sang nhánh khác để sửa bug:
```bash
git stash               # Cất tạm toàn bộ thay đổi chưa commit
git stash list          # Xem danh sách các stash đã lưu
git stash pop           # Lấy lại thay đổi gần nhất và xoá khỏi danh sách stash
```

### Hoàn tác thay đổi chưa commit (`git restore`)
```bash
git restore <ten-file>          # Huỷ chỉnh sửa ở Working Directory (trở về như commit cuối)
git restore --staged <ten-file> # Đưa file ra khỏi Staging Area (giữ nguyên nội dung đã sửa)
```

### Sửa commit vừa tạo (`git commit --amend`)
Dùng khi vừa commit xong nhưng quên add 1 file hoặc viết sai commit message (chưa push):
```bash
git add <file-quen>
git commit --amend -m "feat: noi dung commit dung"
```

### Quay lại commit cũ (`git reset` vs `git revert`)
- **`git reset` (Dùng cho nhánh cá nhân, chưa push):**
  ```bash
  git reset --soft HEAD~1   # Huỷ commit cuối, giữ nguyên code ở Staging Area
  git reset --mixed HEAD~1  # (Mặc định) Huỷ commit cuối, giữ code ở Working Directory
  git reset --hard HEAD~1   # CẨN THẬN: Huỷ commit cuối và XOÁ SẠCH thay đổi
  ```
- **`git revert` (Dùng cho nhánh chung đã push như `develop`, `main`):**
  ```bash
  git revert <commit-hash>  # Tạo một commit mới đảo ngược lại thay đổi của commit cũ (không xoá lịch sử)
  ```

---

## 6. Kiểm tra lịch sử & Tìm kiếm

```bash
git log --oneline --graph --decorate -n 15  # Xem cây lịch sử 15 commit gần nhất gọn đẹp
git show <commit-hash>                      # Xem chi tiết thay đổi của 1 commit
git blame <ten-file>                        # Xem từng dòng code do ai viết và ở commit nào
git cherry-pick <commit-hash>               # Bốc riêng 1 commit từ nhánh khác sang nhánh hiện tại
```

---

## 7. Quy trình làm việc nhóm chuẩn (Pull Request Workflow)

1. **Cập nhật nhánh gốc:** `git switch develop && git pull origin develop`
2. **Tạo nhánh tính năng:** `git switch -c feature/ten-tinh-nang`
3. **Code & Commit nhỏ gọn:** Chia nhỏ commit theo từng phần việc rõ ràng.
4. **Đồng bộ trước khi tạo PR:**
   ```bash
   git pull origin develop   # Kéo code mới nhất của team về để xử lý conflict (nếu có) trên máy trước
   ```
5. **Đẩy nhánh lên GitHub:** `git push -u origin feature/ten-tinh-nang`
6. **Tạo Pull Request (PR)** trên GitHub từ `feature/ten-tinh-nang` -> `develop`, mô tả rõ thay đổi và nhờ đồng đội review.
7. **Sau khi PR được merge:** Xoá nhánh thừa để repo gọn gàng.

---

## 8. Những nguyên tắc sống còn (Best Practices)

- **Pull trước khi bắt đầu:** Luôn `git pull` trước khi tạo nhánh mới hoặc bắt đầu ngày làm việc.
- **Commit nhỏ, mục đích rõ ràng:** Tránh dồn cả trăm file vào 1 commit `"update code"`.
- **Không push code lỗi lên nhánh chung:** Đảm bảo code chạy/build được trước khi push.
- **Tuyệt đối cẩn thận với `--force` (`-f`):** Không dùng `git push --force` lên `main` hoặc `develop` vì sẽ ghi đè lịch sử của cả nhóm. Nếu cần đẩy lại nhánh cá nhân sau khi `rebase`/`amend`, hãy ưu tiên `git push --force-with-lease`.
- **Kiểm tra `git status` và `git diff` trước khi commit:** Tránh đưa nhầm file log, file cấu hình cá nhân hoặc đoạn `console.log` thừa vào repo.
