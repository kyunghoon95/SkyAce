# GitHub + Cloudflare Pages로 배포하기

SKY ACE를 인터넷 주소로 올려서 친구들이 브라우저(PC·휴대폰)에서 바로 할 수 있게 하는 방법.
빌드 과정이 없으니 폴더를 그대로 GitHub에 올리면, Cloudflare Pages가 자동으로 가져가 새 주소에 반영한다.

- 저장소: https://github.com/kyunghoon95/SkyAce
- **게임 주소: https://skyace.pages.dev/** (Cloudflare Pages)
- 예전 주소: https://kyunghoon95.github.io/SkyAce/ (GitHub Pages, 이미 링크를 받은 친구들을 위해 켜 둠. 같이 갱신됨)

---

## 1. 처음 한 번만 하는 준비

### 1-1. 필요한 것
- **GitHub 계정**: https://github.com 에서 가입
- **Git**: https://git-scm.com 에서 설치 (Windows는 "Git for Windows". 로그인 도구 Git Credential Manager가 같이 깔림)

설치 확인:
```bash
git --version
```

### 1-2. 내 이름과 이메일 등록 (컴퓨터마다 한 번)
커밋(저장 기록)에 작성자로 남는 정보. **공개 저장소에서는 누구나 볼 수 있다.**
이메일을 숨기고 싶으면 GitHub → Settings → Emails 에서 "Keep my email addresses private"를 켜고, 거기 나오는 `숫자+아이디@users.noreply.github.com` 주소를 쓴다.
```bash
git config --global user.name "내이름"
git config --global user.email "내이메일@example.com"
```

### 1-3. GitHub에서 빈 저장소 만들기
1. github.com 오른쪽 위 **+** → **New repository**
2. Repository name: 예) `SkyAce` (게임 주소에 들어감)
3. **Public** 선택 (무료 계정은 공개 저장소여야 GitHub Pages 사용 가능)
4. "Add a README file" 등은 **체크하지 않음** → **Create repository**
5. 나오는 주소 `https://github.com/아이디/SkyAce.git` 를 복사

### 1-4. 게임 폴더를 저장소로 만들고 첫 업로드
게임 폴더에서 Git Bash(또는 터미널)를 열고:
```bash
cd "D:/고경훈/탄막게임"

# 올리지 않을 파일 (편집기 설정 폴더)
echo ".vscode/" > .gitignore

git init -b main                 # 이 폴더를 git 저장소로 만듦 (기본 브랜치 이름 main)
git add .                        # 모든 파일을 저장 대상에 올림
git status                       # 올라갈 파일 목록 확인
git commit -m "SKY ACE 첫 배포"   # 저장(커밋)

git remote add origin https://github.com/아이디/SkyAce.git   # GitHub 저장소 주소 연결
git push -u origin main          # GitHub로 보내기
```
- 처음 `git push` 하면 **GitHub 로그인 창**이 뜬다 → "Sign in with your browser"로 로그인·승인
- 한 번 로그인하면 다음부터는 묻지 않는다

### 1-5. GitHub Pages 켜기
1. 저장소 페이지 → **Settings** → 왼쪽 **Pages**
2. Build and deployment → Source: **Deploy from a branch**
3. Branch: **main**, 폴더: **/ (root)** → **Save**
4. 1~2분 뒤 `https://아이디.github.io/SkyAce/` 로 접속

### 1-6. Cloudflare Pages 연결 (지금 쓰는 주소, 이미 끝남)
- Cloudflare의 `skyace` 프로젝트가 GitHub 저장소 `SkyAce`의 main 브랜치와 연결돼 있다. 따로 할 일 없이 `git push`만 하면 자동 배포된다
- 배포 확인: https://dash.cloudflare.com → **Workers & Pages** → **skyace** → Deployments
- 저장소를 비공개로 바꾸면 무료 계정에서는 예전 GitHub 주소가 열리지 않는다
- 이 컴퓨터에 저장된 최고 점수·이름은 주소마다 따로다. 온라인 순위표는 두 주소가 함께 쓴다

---

## 2. 게임을 고친 뒤 다시 올리기 (매번)

```bash
cd "D:/고경훈/탄막게임"

git status                       # 바뀐 파일 확인
git add .                        # 바뀐 파일 전부 저장 대상에
git commit -m "무엇을 바꿨는지 짧게"   # 예) "2스테이지 보스 그림 교체"
git push                         # GitHub로 보내기
```
- 1~2분 뒤 같은 주소에 반영된다
- 바로 안 바뀌어 보이면 브라우저에서 **Ctrl + F5** (캐시 무시 새로고침). 휴대폰은 탭을 닫았다 다시 열기
- 배포 진행 상황: Cloudflare는 1-6의 Deployments, 예전 주소는 저장소 → **Actions** 탭 (초록 체크면 완료)

### 특정 파일만 올리고 싶을 때
```bash
git add js/bosses.js assets/boss/serpent2.png
git commit -m "2스테이지 보스 수정"
git push
```

---

## 2-1. VS Code에서 하기 (Git Bash 대신)

VS Code만으로도 위 과정을 모두 할 수 있다. **버튼으로 하는 방법**과 **VS Code 터미널에서 명령어로 하는 방법** 두 가지.
(Git은 따로 설치돼 있어야 한다 → 1-1 참고)

### 방법 A. 버튼으로 (소스 제어 화면)

**처음 올릴 때 (저장소를 아직 안 만들었을 때)**
1. VS Code에서 **파일 → 폴더 열기** → `D:\고경훈\탄막게임`
2. 왼쪽 막대의 **소스 제어** 아이콘(갈라지는 가지 모양) 클릭 — 단축키 `Ctrl + Shift + G`
3. **Publish to GitHub (GitHub에 게시)** 버튼 클릭
   - 처음이면 "GitHub로 로그인" 창이 뜸 → 브라우저에서 로그인·허용
   - 위쪽에 저장소 이름 입력 칸이 나옴 → `SkyAce` 입력 → **Publish to GitHub public repository** (공개) 선택
   - 올릴 파일 목록이 나오면 `.vscode` 체크를 빼고 **확인**
4. 끝나면 오른쪽 아래에 "Open on GitHub" 알림 → 1-5처럼 GitHub Pages 켜기

> 이미 GitHub에 빈 저장소를 만들어 둔 경우: `Ctrl + Shift + P` → **Git: Initialize Repository**(저장소 초기화) → **Git: Add Remote**(원격 추가) → 저장소 주소 붙여넣기 → 이름 `origin` → 아래 "고친 뒤 올리기"와 같이 커밋·푸시

**고친 뒤 올리기 (매번)**
1. 소스 제어 화면(`Ctrl + Shift + G`)을 열면 **바뀐 파일 목록**이 보인다 (파일을 누르면 바뀐 부분이 좌우로 비교돼서 보임)
2. 위쪽 **메시지 칸**에 무엇을 바꿨는지 적기 (예: `2스테이지 보스 그림 교체`)
3. **✓ 커밋(Commit)** 버튼 클릭
   - "스테이징된 변경 내용이 없습니다. 모두 커밋할까요?"가 나오면 **예(Yes)** → 바뀐 파일 전부 커밋
   - 일부 파일만 올리려면 파일 이름 옆 **+** 를 눌러 그 파일만 올린 뒤 커밋
4. **변경 내용 동기화(Sync Changes)** 버튼 클릭 (또는 왼쪽 아래 상태 표시줄의 ⟳ 화살표) → GitHub로 보내기 완료

| 버튼 / 메뉴 | 같은 명령어 |
|---|---|
| 파일 옆 **+** (변경 내용 스테이징) | `git add 파일` |
| **변경 내용** 옆 **+** (모두 스테이징) | `git add .` |
| **✓ 커밋** | `git commit -m "메시지"` |
| **변경 내용 동기화** / ⟳ | `git pull` 후 `git push` |
| 파일 옆 **↶** (변경 내용 취소) | `git restore 파일` (**되돌릴 수 없음**) |
| 왼쪽 아래 브랜치 이름 `main` | 지금 브랜치 표시 |

### 방법 B. VS Code 터미널에서 명령어로

1. 메뉴 **터미널 → 새 터미널** — 단축키 ``Ctrl + ` `` (숫자 1 왼쪽 키)
2. 아래쪽에 터미널이 열린다. 폴더를 VS Code로 열었다면 이미 게임 폴더 위치라 `cd`가 필요 없다
3. 2장(고친 뒤 다시 올리기)과 **같은 명령어를 그대로** 입력하면 된다:
```powershell
git status
git add .
git commit -m "무엇을 바꿨는지 짧게"
git push
```

**Windows VS Code 터미널은 기본이 PowerShell** — git 명령어는 똑같지만 몇 가지가 다르다:
- 첫 업로드(1-4)의 `.gitignore` 만들기는 PowerShell에서 `echo ... >`를 쓰면 글자 깨진 파일이 생길 수 있다. 대신:
  ```powershell
  Set-Content .gitignore ".vscode/" -Encoding utf8
  ```
  또는 VS Code에서 새 파일 `.gitignore`를 만들고 `.vscode/` 한 줄을 적어 저장
- 첫 업로드 전체 (PowerShell):
  ```powershell
  cd "D:\고경훈\탄막게임"
  Set-Content .gitignore ".vscode/" -Encoding utf8
  git init -b main
  git add .
  git commit -m "SKY ACE 첫 배포"
  git remote add origin https://github.com/아이디/SkyAce.git
  git push -u origin main
  ```
- Git Bash가 편하면 터미널 오른쪽 위 **+ 옆 ⌄** → **Git Bash**를 골라 열 수 있다 (그러면 1~2장의 명령어를 그대로 사용)

---

## 3. 자주 쓰는 명령어

| 명령어 | 하는 일 |
|---|---|
| `git status` | 바뀐 파일, 저장 대상에 올린 파일 보기 |
| `git diff` | 아직 커밋 안 한 변경 내용 자세히 보기 |
| `git log --oneline` | 지금까지의 커밋 목록 (한 줄씩) |
| `git add 파일` / `git add .` | 저장 대상에 올리기 (`.` = 전부) |
| `git commit -m "메시지"` | 저장(커밋) |
| `git push` | GitHub로 보내기 |
| `git pull` | GitHub의 최신 내용 받아오기 (다른 컴퓨터에서 작업했을 때) |
| `git restore 파일` | 커밋 안 한 변경을 버리고 마지막 커밋 상태로 되돌리기 (**되돌릴 수 없음**) |
| `git restore --staged 파일` | `git add` 한 것만 취소 (파일 내용은 그대로) |
| `git remote -v` | 연결된 GitHub 주소 확인 |

---

## 4. 링크 미리보기(섬네일)

카카오톡·디스코드 등에 링크를 보내면 나오는 제목·설명·그림은 `index.html`의 `<head>`에 있는 Open Graph 태그로 정한다.

```html
<meta property="og:title" content="SKY ACE">
<meta property="og:description" content="세로 스크롤 탄막 슈팅게임 — 친구들과 온라인 순위 대결!">
<meta property="og:image" content="https://skyace.pages.dev/assets/og.png?v=1">
```
- 섬네일 그림: `assets/og.png` (**1200×630** 권장)
- `og:image`는 반드시 `https://`로 시작하는 **전체 주소**
- 그림을 바꾸면 `?v=1` → `?v=2` 처럼 숫자를 올린 뒤 push (앱들이 예전 그림을 기억하기 때문)
- **카카오톡**은 링크 정보를 오래 기억함 → https://developers.kakao.com/tool/debugger/sharing 에서 게임 주소를 넣고 **캐시 초기화**

---

## 5. 배포할 때 알아 둘 것

- **개발모드(F2)**: 내 컴퓨터에서 `index.html`을 직접 열거나 localhost일 때만 켜진다 (`js/core.js`의 `G.devHost`). 배포 주소에서는 F2가 동작하지 않아 친구들이 무적·스테이지 건너뛰기를 쓸 수 없다
- **온라인 순위표**: Firebase 설정은 `docs/firebase-setup.md`. 주소가 바뀌어도 그대로 동작 (도메인 제한 없음)
- **공개 저장소**: 코드·그림·README가 모두 공개된다. 비밀번호나 개인 키 같은 것은 절대 올리지 않는다 (Firebase apiKey는 공개해도 되는 값)

---

## 6. 문제가 생겼을 때

| 증상 | 해결 |
|---|---|
| `git push`에서 로그인 창이 안 뜸 | 작업 표시줄에 숨어 있는지 확인. 그래도 안 되면 `git credential-manager github login` |
| `! [rejected] ... (fetch first)` | GitHub 쪽에 내 컴퓨터에 없는 변경이 있음 → `git pull` 후 다시 `git push` |
| `LF will be replaced by CRLF` 경고 | 줄바꿈 형식 안내일 뿐, 무시해도 됨 |
| 예전 GitHub 주소가 404 | Settings → Pages에서 Branch가 main / (root)인지 확인. 첫 배포는 몇 분 걸릴 수 있음 |
| 고쳤는데 사이트가 그대로 | Cloudflare의 Deployments(예전 주소는 Actions 탭)에서 배포가 끝났는지 확인 → Ctrl + F5 |
| 커밋 메시지를 잘못 씀 (아직 push 전) | `git commit --amend -m "새 메시지"` |
