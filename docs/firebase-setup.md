# Firebase 설정 방법 (온라인 순위표)

SKY ACE 순위표를 여러 사람이 함께 쓰도록 Firebase(Firestore)를 준비하는 방법입니다.

- 작성일: 2026-12-21
- 현재 상태: **설정과 게임 연결 완료 (2026-12-21).** 프로젝트 ID는 `skyace`이고, 연결 코드는 `js/online.js`에 있습니다.
- 메뉴 이름은 Firebase 화면 버전에 따라 조금 다를 수 있습니다.

## 진행 확인

- [x] 1. 프로젝트 만들기
- [x] 2. 데이터베이스 만들기
- [x] 3. 규칙 넣기
- [x] 4. 웹 앱 등록하기
- [x] 5. 연결 정보 전달하기

## 1. 프로젝트 만들기

1. <https://console.firebase.google.com> 에 구글 계정으로 로그인합니다.
2. **프로젝트 만들기**를 누르고 이름을 `skyace`처럼 정합니다.
   - 프로젝트 ID는 게임 파일에 들어가 남이 볼 수 있으니 본명이나 회사명은 넣지 않습니다.
3. Google 애널리틱스는 필요 없으니 끕니다.
4. 요금제는 무료인 **Spark** 그대로 두고, 카드는 등록하지 않습니다.

## 2. 데이터베이스 만들기

1. 왼쪽 메뉴에서 **Databases & Storage → Firestore**로 들어가 **데이터베이스 만들기**를 누릅니다.
   - 비슷한 이름의 Realtime Database가 아닙니다.
2. **Standard 버전**을 고르고, ID는 `(default)` 그대로 둡니다.
3. 위치는 **asia-northeast3 (Seoul)** 을 고릅니다. **나중에 바꿀 수 없습니다.**
4. **프로덕션 모드**를 고릅니다.
   - 테스트 모드는 누구나 기록을 고칠 수 있어 위험합니다.

## 3. 규칙 넣기

Firestore의 **규칙(Rules)** 탭에서 내용을 모두 지우고, 아래를 붙여 넣은 뒤 **게시**를 누릅니다.

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /ranking/{name} {
      function valid() {
        let d = request.resource.data;
        return name.matches('^[0-9A-Za-z가-힣ㄱ-ㅎㅏ-ㅣ ]{1,8}$')
          && d.keys().hasOnly(['score', 'date', 'ver'])
          && d.keys().hasAll(['score', 'date', 'ver'])
          && d.score is int && d.score > 0 && d.score < 100000000
          && d.date == request.time
          && d.ver is string && d.ver.size() <= 10;
      }
      allow get: if true;
      allow list: if request.query.limit <= 10;
      allow create: if valid();
      allow update: if valid() && request.resource.data.score > resource.data.score;
      allow delete: if false;
    }
  }
}
```

| 동작 | 허용 범위 |
|---|---|
| 순위표 보기 | 누구나, 한 번에 10개까지 |
| 새 이름 등록 | 이름 8자 이하(한글·영문·숫자·공백), 점수 1 ~ 99,999,999 |
| 같은 이름 다시 등록 | 더 높은 점수일 때만 |
| 삭제 | 게임에서는 불가. Firebase 관리 화면에서만 가능 |

> 2026-12-21에 실제 서버에서 확인: 새 이름 등록과 10개 읽기는 허용되고, 같거나 낮은 점수·항목 추가·시각 조작·글자 점수·삭제·11개 이상 읽기는 거부됨.
> 확인하지 않은 것: 더 높은 점수로 바꾸기, 이름 규칙 위반, 점수 상한.

### 기록 지우기

Firebase 콘솔의 **Firestore → 데이터 → ranking**에서 이름을 고르고, 점 3개 메뉴의 **문서 삭제**를 누릅니다.

## 4. 웹 앱 등록하기

1. 왼쪽 위 **톱니바퀴 → 프로젝트 설정 → 일반**에서 아래쪽 **내 앱**의 `</>`(웹)를 누릅니다.
2. 앱 이름을 `skyace`로 적고, **Firebase 호스팅은 체크하지 않은 채** 등록합니다.

## 5. 연결 정보 전달하기

등록하면 나오는 `firebaseConfig`에서 아래 두 값만 Claude에게 붙여 넣습니다.

```
apiKey: "..."
projectId: "..."
```

- 이 `apiKey`는 게임에 넣어 공개해도 되는 값입니다. 기록은 3단계의 규칙이 보호합니다.
- **구글 비밀번호와 "서비스 계정"의 비공개 키(JSON 파일)는 누구에게도 보내지 말고, 이 폴더에도 저장하지 않습니다.**

## 알아 둘 점

- 무료 사용량은 하루 읽기 5만 건, 쓰기 2만 건입니다(2026-12 확인). 순위표를 한 번 열면 최대 10건을 읽으므로 하루 약 5,000번 볼 수 있습니다. 조건은 바뀔 수 있습니다.
- 점수 조작을 완전히 막을 수는 없습니다.
- 같은 이름을 쓰는 사람끼리는 구분되지 않습니다.

## 참고

- [Firestore 시작하기](https://firebase.google.com/docs/firestore/quickstart)
- [데이터베이스 관리](https://firebase.google.com/docs/firestore/manage-databases)
- [Firebase API 키](https://firebase.google.com/docs/projects/api-keys)
- [사용량과 제한](https://firebase.google.com/docs/firestore/quotas)
