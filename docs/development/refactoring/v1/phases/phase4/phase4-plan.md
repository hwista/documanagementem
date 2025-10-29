# Phase 4 실행 계획: Context 통합 및 최종 정리

**작성일**: 2025-10-29  
**예상 소요 시간**: 9-13시간  
**완료 상태**: ⏳ 계획 단계

---

## 🎯 Phase 4 목표

Phase 3에서 연기된 고위험 작업 및 프로젝트 최종 정리:
1. **Context 중복 제거**: expandedFolders/selectedFile 통합
2. **Split View UI**: 모달 방식 → 나란히 보기 전환
3. **useAutoScroll 통합**: 스크롤 동기화 적용
4. **통합 테스트**: 전체 기능 검증
5. **문서화 완료**: 개발 문서 업데이트

---

## 📊 Phase 3.5에서 넘어온 이슈

### 1. Context 중복 관리 (🔴 Critical)

**문제점**:
```typescript
// WikiContext.tsx - 중복 1
const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
const [selectedFile, setSelectedFile] = useState<string | null>(null);

// useTreeData.ts - 중복 2
const [expandedFolders, setExpandedFolders] = useState<Set<string>>(
  options.initialExpanded || new Set()
);
const [selectedFile, setSelectedFile] = useState<string | null>(
  options.initialSelected || null
);
```

**현재 해결책**: 동기화 패턴 (안정적이지만 기술 부채)

**Phase 4 목표**: TreeDataContext를 단일 소스로 승격

---

### 2. useAutoScroll 미통합 (🟡 Medium)

**현재 상태**:
- 훅 구현 완료 (142라인)
- WikiEditor는 모달 기반 미리보기 사용
- 스크롤 동기화 불가능

**Phase 4 목표**: Split View UI 구현 후 통합

---

## 🚀 실행 계획

### 🎯 Step 1: Context 통합 (3-4시간, 🔴 High Priority)

#### 1.1 TreeDataContext 활성화
**파일**: `contexts/TreeDataContext.tsx` (이미 생성됨, 60라인)

**작업**:
```typescript
// 1. TreeDataContext Provider를 WikiApp에 적용
// app/wiki/WikiApp.tsx
import { TreeDataProvider } from '@/contexts/TreeDataContext';

export default function WikiApp() {
  return (
    <WikiProvider>
      <TreeDataProvider> {/* 추가 */}
        <div className="wiki-container">
          {/* 기존 코드 */}
        </div>
      </TreeDataProvider>
    </WikiProvider>
  );
}
```

#### 1.2 WikiContext 중복 제거
**파일**: `contexts/WikiContext.tsx`

**작업**:
```typescript
// 제거할 상태
- const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
- const [selectedFile, setSelectedFile] = useState<string | null>(null);

// 제거할 함수
- handleFileSelect
- toggleFolder
- expandAll
- collapseAll
```

#### 1.3 WikiSidebar 업데이트
**파일**: `components/WikiSidebar.tsx`

**작업**:
```typescript
// Before
import { useWiki } from '@/contexts/WikiContext';
const { expandedFolders, setExpandedFolders, selectedFile, setSelectedFile } = useWiki();

// After
import { useTreeDataContext } from '@/contexts/TreeDataContext';
const { 
  expandedFolders, 
  toggleFolder, 
  selectedFile, 
  selectFile 
} = useTreeDataContext();
```

#### 1.4 통합 테스트
**체크리스트**:
- [ ] 파일 트리 렌더링 정상
- [ ] 검색 기능 동작
- [ ] 폴더 확장/축소 동작
- [ ] 파일 선택 동작
- [ ] 새로 고침 시 상태 유지

**예상 이슈**:
- WikiContext 의존성 있는 다른 컴포넌트 영향
- 상태 초기화 타이밍 문제

---

### 🎨 Step 2: Split View UI 구현 (2-3시간, 🟡 Medium Priority)

#### 2.1 레이아웃 변경
**파일**: `components/WikiEditor.tsx`

**현재 구조 (모달 방식)**:
```typescript
{showPreviewModal && (
  <div className="fixed inset-0 z-50 bg-black/80">
    <div className="h-full overflow-auto p-8">
      <ReactMarkdown>{editorContent}</ReactMarkdown>
    </div>
  </div>
)}
```

**새 구조 (Split View)**:
```typescript
<div className="flex h-full">
  {/* 좌측: 에디터 */}
  <div className="flex-1 border-r">
    <textarea
      ref={editorRef}
      className="w-full h-full"
      value={content}
      onChange={handleChange}
    />
  </div>
  
  {/* 우측: 미리보기 */}
  {showPreview && (
    <div
      ref={previewRef}
      className="flex-1 overflow-auto p-6"
    >
      <ReactMarkdown>{content}</ReactMarkdown>
    </div>
  )}
</div>
```

#### 2.2 UI 컨트롤 추가
**기능**:
- 미리보기 토글 버튼
- 분할 비율 조정 (선택적)
- 전체 화면 모드 (선택적)

#### 2.3 반응형 처리
```typescript
// 모바일: 세로 분할 또는 탭 전환
// 태블릿: 좌우 분할
// 데스크톱: 좌우 분할 + 리사이즈 가능
```

---

### 🔄 Step 3: useAutoScroll 통합 (30분-1시간, 🟢 Low Priority)

#### 3.1 WikiEditor에 적용
**파일**: `components/WikiEditor.tsx`

**작업**:
```typescript
import { useAutoScroll } from '@/hooks/useAutoScroll';

const {
  editorRef,
  previewRef,
  isSyncing,
  toggle: toggleSync
} = useAutoScroll({
  enabled: true,
  syncDirection: 'both',
  debounceMs: 50
});

// ref 연결
<textarea ref={editorRef} />
<div ref={previewRef}> {/* 미리보기 */} </div>
```

#### 3.2 동기화 토글 UI
```typescript
<button onClick={toggleSync}>
  {isSyncing ? (
    <>🔗 동기화 활성화</>
  ) : (
    <>🔓 동기화 비활성화</>
  )}
</button>
```

---

### 🧪 Step 4: 통합 테스트 (2-3시간, 🔴 High Priority)

#### 4.1 기능 테스트 체크리스트

**파일 시스템**:
- [ ] 파일 생성 (파일/폴더)
- [ ] 파일 삭제
- [ ] 파일 이름 변경
- [ ] 파일 이동 (드래그앤드롭)
- [ ] 파일 검색
- [ ] 파일 선택

**에디터**:
- [ ] 내용 입력
- [ ] 자동 저장 (30초)
- [ ] 수동 저장
- [ ] Undo/Redo
- [ ] 미리보기 표시
- [ ] 스크롤 동기화

**UI/UX**:
- [ ] 사이드바 리사이즈
- [ ] 모달 표시 (생성/삭제/메시지)
- [ ] 알림 시스템
- [ ] 컨텍스트 메뉴
- [ ] 키보드 단축키

#### 4.2 성능 프로파일링

**도구**:
- React DevTools Profiler
- Chrome Performance Tab
- Lighthouse Audit

**메트릭**:
- 초기 로딩 시간: < 2초
- 파일 선택 응답: < 100ms
- 검색 응답: < 200ms
- 리사이즈 끊김 없음 (60fps)

#### 4.3 크로스 브라우저 테스트

**브라우저**:
- [ ] Chrome (최신)
- [ ] Firefox (최신)
- [ ] Safari (최신)
- [ ] Edge (최신)

**해상도**:
- [ ] 모바일 (375px)
- [ ] 태블릿 (768px)
- [ ] 데스크톱 (1920px)

---

### 📚 Step 5: 문서화 완료 (1-2시간, 🟡 Medium Priority)

#### 5.1 API 문서 업데이트
**파일**: `docs/development/api.md`

**추가 내용**:
- Custom Hooks 섹션 링크
- Context API 사용법
- 에러 처리 패턴

#### 5.2 컴포넌트 가이드 업데이트
**파일**: `docs/development/components.md`

**추가 내용**:
- WikiEditor Split View 설명
- TreeDataContext 사용법
- useAutoScroll 예제

#### 5.3 아키텍처 다이어그램 작성
**새 파일**: `docs/development/architecture.md`

**내용**:
```
프로젝트 구조
├── 컴포넌트 계층
├── 상태 관리 흐름
├── 데이터 흐름
└── 최적화 전략
```

#### 5.4 마이그레이션 가이드
**새 파일**: `docs/development/migration-guide.md`

**내용**:
- v0 → v1 변경 사항
- Breaking Changes
- 업그레이드 방법

---

## ⚠️ 리스크 관리

### 높은 리스크 작업

| 작업 | 리스크 레벨 | 완화 방안 |
|------|-------------|-----------|
| Context 통합 | 🔴 High | 단계별 적용, 롤백 지점 확보 |
| Split View UI | 🟡 Medium | 모달 방식 백업 유지 |
| useAutoScroll | 🟢 Low | 선택적 기능 (토글 가능) |

### 롤백 계획

```bash
# Git 태그 생성
git tag phase3-stable

# 문제 발생 시 롤백
git revert <commit-hash>

# 또는 전체 롤백
git reset --hard phase3-stable
```

---

## 📈 성공 지표

### 완료 조건

- [x] Phase 3 완료 (98%)
- [ ] Context 통합 완료 (0%)
- [ ] Split View 구현 (0%)
- [ ] useAutoScroll 통합 (0%)
- [ ] 통합 테스트 통과 (0%)
- [ ] 문서화 완료 (0%)
- [ ] 빌드 0 에러 유지 (현재 ✅)

### 품질 메트릭

**코드 품질**:
- 타입 커버리지: > 95%
- 컴포넌트 평균 라인: < 200줄
- 단일 책임 원칙 준수: 100%

**성능**:
- Lighthouse 점수: > 90
- 초기 로딩: < 2초
- TTI (Time to Interactive): < 3초

---

## 🔄 단계별 체크리스트

### Step 1: Context 통합 (3-4시간)
- [ ] TreeDataContext Provider 적용
- [ ] WikiContext 중복 제거
- [ ] WikiSidebar 업데이트
- [ ] 통합 테스트
- [ ] Git 커밋 (feat: integrate TreeDataContext)

### Step 2: Split View UI (2-3시간)
- [ ] 레이아웃 변경
- [ ] UI 컨트롤 추가
- [ ] 반응형 처리
- [ ] 스타일링
- [ ] Git 커밋 (feat: implement split view editor)

### Step 3: useAutoScroll (30분-1시간)
- [ ] WikiEditor에 적용
- [ ] 동기화 토글 UI
- [ ] 테스트
- [ ] Git 커밋 (feat: add auto scroll sync)

### Step 4: 통합 테스트 (2-3시간)
- [ ] 기능 테스트
- [ ] 성능 프로파일링
- [ ] 크로스 브라우저 테스트
- [ ] 버그 수정
- [ ] Git 커밋 (test: comprehensive integration testing)

### Step 5: 문서화 (1-2시간)
- [ ] API 문서 업데이트
- [ ] 컴포넌트 가이드 업데이트
- [ ] 아키텍처 다이어그램
- [ ] 마이그레이션 가이드
- [ ] Git 커밋 (docs: complete phase 4 documentation)

---

## 📊 예상 타임라인

```
Day 1 (4-5시간):
├── Context 통합 (3-4시간)
└── Split View 시작 (1시간)

Day 2 (4-5시간):
├── Split View 완료 (1-2시간)
├── useAutoScroll 통합 (1시간)
└── 통합 테스트 시작 (2시간)

Day 3 (2-3시간):
├── 통합 테스트 완료 (1시간)
└── 문서화 (1-2시간)
```

**총 예상 시간**: 9-13시간

---

## 🎉 Phase 4 완료 후 상태

### 아키텍처 개선
- ✅ 단일 소스 Context 패턴
- ✅ 완전한 컴포넌트 분리
- ✅ 재사용 가능한 훅 시스템
- ✅ Split View UI

### 코드 메트릭
- 타입 안전성: 100%
- 코드 중복: < 5%
- 컴포넌트 평균 크기: < 200줄
- 훅 추출: 5개 (1,151라인)

### 개발자 경험
- 명확한 문서화
- 일관된 패턴
- 쉬운 확장성
- 빠른 온보딩

---

## 🔗 관련 문서

- [Phase 3 완료 보고서](../phase3/phase3-overall-summary.md)
- [Phase 3.5 완료 보고서](../phase3/phase3.5-completion-report.md)
- [리팩토링 v1 개요](../../README.md)
- [리팩토링 목표](../../goals.md)

---

**📅 작성일**: 2025-10-29  
**👤 작성자**: GitHub Copilot  
**🚀 다음 단계**: Context 통합부터 시작
