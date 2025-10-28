'use client';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Card } from '@/components/ui/card';
import CreateFileModal from '@/components/CreateFileModal';
import TreeComponent from '@/components/TreeComponent';
import MessageModal from '@/components/MessageModal';
import NotificationContainer from '@/components/NotificationContainer';
import { useMessage } from '@/hooks/useMessage';
import { NotificationProvider, useNotification } from '@/contexts/NotificationContext';
import { Button } from '@/components/ui/button';
import { normalizePath } from '@/utils/pathUtils';
import { isMarkdownFile } from '@/utils/fileUtils';
import { fileApi, getErrorMessage } from '@/utils/apiClient';
import { logger, safeAsync, PerformanceTimer } from '@/utils/errorUtils';
  // import { fileSystemService } from '@/lib/services/FileSystemService';
  // import { useFileSystem } from '@/hooks/services/useFileSystem';
  import { useFileSystem } from '@/hooks/services/useFileSystem';
import type { FileNode } from '@/types';

function WikiPage() {
  // Phase 1.3 - Service Layer Integration: 완전히 비활성화하여 무한 루프 방지
  // const fileSystemService = useFileSystem();
  
  // 기존 상태 유지 (점진적 마이그레이션을 위해)
  // const [treeData, setTreeData] = useState<FileNode[]>([]);
  // 서비스 레이어의 files 상태를 사용하므로 treeData 상태 제거
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [content, setContent] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [sidebarWidth, setSidebarWidth] = useState(320);
  const [newlyCreatedItems, setNewlyCreatedItems] = useState<Set<string>>(new Set());
  const [updatedItems, setUpdatedItems] = useState<Set<string>>(new Set());
  
  // 이름 변경 상태
  const [renamingItem, setRenamingItem] = useState<{
    path: string;
    newName: string;
  } | null>(null);

  // 메시지 모달 훅
  const { messageState, hideMessage, showError } = useMessage();
  const { addNotification } = useNotification();
  
  // 서비스 레이어 훅
  const { files, refreshFileTree, loadFileTree } = useFileSystem();

  // 모달 상태
  const [createModal, setCreateModal] = useState<{
    isOpen: boolean;
    mode: 'file' | 'folder';
    initialPath: string;
  }>({
    isOpen: false,
    mode: 'file',
    initialPath: ''
  });

  // 모달에서 파일/폴더 생성 처리
  const handleCreateFromModal = async (params: { name: string; extension: string; path: string; type: 'file' | 'folder' }) => {
    const timer = new PerformanceTimer('파일/폴더 생성');
    logger.info('handleCreateFromModal 시작', { params });
    
    try {
      await safeAsync(async () => {
        if (params.type === 'file') {
          const fullPath = params.path 
            ? `${params.path}/${params.name}${params.extension ? `.${params.extension}` : '.md'}`
            : `${params.name}${params.extension ? `.${params.extension}` : '.md'}`;
          
          // 파일 중복 검사 (재귀적으로 모든 노드 검사)
          const checkDuplicateFile = (nodes: FileNode[]): boolean => {
            return nodes.some(node => {
              if (node.path === fullPath && node.type === 'file') return true;
              return node.children ? checkDuplicateFile(node.children) : false;
            });
          };
          
          if (checkDuplicateFile(files)) {
            throw new Error(`이미 같은 이름의 파일이 존재합니다: "${params.name}${params.extension ? `.${params.extension}` : '.md'}"`);
          }
          
          const content = params.extension === 'md' ? `# ${params.name}\n\n` :
                         params.extension === 'json' ? '{\n  \n}' :
                         params.extension === 'js' ? '// JavaScript 파일\n\n' :
                         params.extension === 'ts' ? '// TypeScript 파일\n\n' :
                         params.extension === 'css' ? '/* CSS 파일 */\n\n' : '';
          
          const response = await fileApi.create(fullPath, content);
          
          if (!response.success) {
            throw new Error(`파일 생성 실패: ${getErrorMessage(response)}`);
          }

          fetchTree();
          setSelectedFile(fullPath);
          loadFile(fullPath);
          
          // fetchTree가 완료된 후 새로 생성된 항목 표시 (약간의 지연)
          setTimeout(() => {
            logger.debug('새로 생성된 파일 추가', { fullPath });
            setNewlyCreatedItems(prev => {
              const newSet = new Set([...prev, fullPath]);
              logger.debug('newlyCreatedItems 업데이트 (파일)', { newSet: Array.from(newSet) });
              return newSet;
            });
          }, 100);
          
          logger.info('파일 생성 성공', { fullPath });

        } else {
          const fullPath = params.path 
            ? `${params.path}/${params.name}`
            : params.name;
          
          // 폴더 중복 검사 (재귀적으로 모든 노드 검사)
          const checkDuplicateFolder = (nodes: FileNode[]): boolean => {
            return nodes.some(node => {
              if (node.path === fullPath && node.type === 'directory') return true;
              return node.children ? checkDuplicateFolder(node.children) : false;
            });
          };
          
          if (checkDuplicateFolder(files)) {
            throw new Error(`이미 같은 이름의 폴더가 존재합니다: "${params.name}"`);
          }
          
          const response = await fileApi.createFolder(fullPath);
          
          if (!response.success) {
            throw new Error(`폴더 생성 실패: ${getErrorMessage(response)}`);
          }

          fetchTree();
          setSelectedFile(fullPath);
          
          // fetchTree가 완료된 후 새로 생성된 항목 표시 (약간의 지연)
          setTimeout(() => {
            logger.debug('새로 생성된 폴더 추가', { fullPath });
            setNewlyCreatedItems(prev => {
              const newSet = new Set([...prev, fullPath]);
              logger.debug('newlyCreatedItems 업데이트 (폴더)', { newSet: Array.from(newSet) });
              return newSet;
            });
          }, 100);
          
          logger.info('폴더 생성 성공', { fullPath });
        }
        logger.info('handleCreateFromModal 완료');
      }, {
        operation: 'handleCreateFromModal',
        component: 'WikiPage',
        context: 'handleCreateFromModal'
      });
      
      timer.end({ success: true });
    } catch (error) {
      timer.end({ success: false });
      logger.error('파일/폴더 생성 중 오류', error);
      throw error;
    }
  };

  // 컨텍스트 메뉴 관련 상태
  const [contextMenu, setContextMenu] = useState<{
    visible: boolean;
    x: number;
    y: number;
    target: FileNode | null;
    type: 'file' | 'folder' | 'empty';
    id: string;
  } | null>(null);

  // 컨텍스트 메뉴 ID 생성용 ref
  const menuIdCounterRef = useRef(0);
  const contextMenuTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const fetchTree = useCallback(async () => {
    const timer = new PerformanceTimer('파일 트리 로드');
    
    try {
      // 서비스 레이어 사용
      logger.info('서비스 레이어를 통해 파일 트리 로드 시작');
      
      const result = await loadFileTree();
      
      await safeAsync(async () => {
        if (result.success && result.data) {
          // 서비스 레이어가 자동으로 상태를 업데이트하므로 setTreeData 제거
          logger.info('파일 트리 로드 성공', { 
            itemCount: result.data.length
          });
        } else {
          throw new Error(result.error || '파일 트리 로드 실패');
        }
      }, {
        operation: 'fetchTree',
        component: 'WikiPage',
        context: 'fetchTree-serviceLayer'
      });

      timer.end({ success: true });
    } catch (error) {
      timer.end({ success: false, error });
      logger.error('파일 트리 로드 실패', { error });
      showError(`파일 목록을 불러오는데 실패했습니다: ${error instanceof Error ? error.message : '알 수 없는 오류'}`);
    }
  }, [showError, loadFileTree]);

  // 이름 변경 함수
  const renameItem = async (oldPath: string, newName: string) => {
    const timer = new PerformanceTimer('파일/폴더 이름 변경');
    
    try {
      await safeAsync(async () => {
        // Windows와 Unix 경로 구분자 모두 처리
        const normalizedOldPath = normalizePath(oldPath);
        const pathParts = normalizedOldPath.split('/');
        const parentPath = pathParts.slice(0, -1).join('/');
        const oldFileName = pathParts[pathParts.length - 1];
        
        // 확장자 처리
        const oldExtension = oldFileName.includes('.') ? oldFileName.split('.').pop() : '';
        const newNameWithExtension = newName.includes('.') ? newName : (oldExtension ? `${newName}.${oldExtension}` : newName);
        
        const newPath = parentPath ? `${parentPath}/${newNameWithExtension}` : newNameWithExtension;
        
        logger.info('이름 변경 시도', { 
          oldPath, 
          normalizedOldPath, 
          newName, 
          newPath, 
          parentPath, 
          oldFileName, 
          oldExtension, 
          newNameWithExtension 
        });
        
        const response = await fileApi.rename(oldPath, newPath);

        if (response.success) {
          logger.info('이름 변경 성공', { oldPath, newPath });
          
          // 트리 새로고침
          fetchTree();
          
          // 이름이 변경된 파일이 현재 선택된 파일이라면 경로 업데이트
          if (selectedFile === oldPath) {
            setSelectedFile(newPath);
          }
          
          // 수정된 항목으로 추가
          setUpdatedItems(prev => {
            const newSet = new Set(prev).add(newPath);
            logger.debug('updatedItems 업데이트 (이름 변경)', { newSet: Array.from(newSet) });
            return newSet;
          });
          
          // 수정된 항목으로 스크롤 (약간의 지연 후)
          setTimeout(() => {
            const element = document.querySelector(`[data-file-path="${newPath}"]`);
            if (element) {
              element.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          }, 100);
          
          // 성공 노티피케이션
          logger.debug('노티피케이션 호출 시도');
          addNotification({
            type: 'success',
            title: '이름 변경 완료',
            message: `"${oldPath.split('/').pop()}"를 "${newName}"로 변경했습니다.`,
            duration: 4000
          });
          logger.debug('노티피케이션 호출 완료');
        } else {
          throw new Error(`이름 변경 실패: ${getErrorMessage(response)}`);
        }
      }, {
        operation: 'renameItem',
        component: 'WikiPage',
        context: 'renameItem'
      });

      timer.end({ 
        success: true,
        oldPath,
        newName
      });
    } catch (error) {
      timer.end({ 
        success: false,
        oldPath,
        newName
      });
      showError(`이름 변경 중 오류가 발생했습니다: ${error instanceof Error ? error.message : '알 수 없는 오류'}`);
    }
  };

  // 리사이저 핸들러
  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    document.body.style.userSelect = 'none'; // 텍스트 선택 방지
    document.body.style.cursor = 'col-resize'; // 커서 고정
    
    const startX = e.clientX;
    const startWidth = sidebarWidth;

    const handleMouseMove = (e: MouseEvent) => {
      const diff = e.clientX - startX;
      const newWidth = Math.max(240, Math.min(800, startWidth + diff)); // 최소 240px, 최대 800px
      setSidebarWidth(newWidth);
    };

    const handleMouseUp = () => {
      document.body.style.userSelect = ''; // 텍스트 선택 복원
      document.body.style.cursor = ''; // 커서 복원
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const loadFile = useCallback(async (path: string) => {
    const timer = new PerformanceTimer('파일 로드');
    
    try {
      logger.info('파일 로드 시도', { path });
      const response = await fileApi.read(path);
      
      if (response.success && response.data) {
        logger.info('파일 로드 성공', { path, contentLength: (response.data as string).length });
        setSelectedFile(path);
        setContent(response.data as string);
        setIsEditing(false);
      } else {
        const errorMessage = getErrorMessage(response);
        logger.error('파일 로드 실패', { path, error: errorMessage });
        showError(`파일 로드 실패: ${errorMessage}`);
      }
    } catch (error) {
      logger.error('파일 로드 중 오류', error, { path });
      showError(`파일 로드 중 오류가 발생했습니다: ${error instanceof Error ? error.message : '알 수 없는 오류'}`);
    } finally {
      timer.end({ path });
    }
  }, [showError]);

  // TreeComponent용 파일 선택 핸들러 (파일만 로드)
  const handleFileSelect = (path: string) => {
    // files에서 해당 경로의 노드를 찾아서 파일인지 확인
    const findNode = (nodes: FileNode[], targetPath: string): FileNode | null => {
      for (const node of nodes) {
        if (node.path === targetPath) {
          return node;
        }
        if (node.children) {
          const found = findNode(node.children, targetPath);
          if (found) return found;
        }
      }
      return null;
    };

    const node = findNode(files, path);
    if (node && node.type === 'file') {
      loadFile(path);
    }
    // 폴더인 경우는 아무것도 하지 않음 (폴더 토글만 발생)
  };

  const saveFile = async () => {
    const timer = new PerformanceTimer('파일 저장');
    
    try {
      if (!selectedFile) {
        throw new Error('저장 실패: 선택된 파일이 없습니다');
      }
      
      logger.info('파일 저장 시도', { selectedFile, contentLength: content.length });
      const response = await fileApi.update(selectedFile, content);
      logger.debug('API 응답', { response });
      
      if (response.success) {
        logger.info('파일 저장 성공', { selectedFile });
        
        // 편집된 파일을 수정된 항목으로 추가
        if (selectedFile) {
          setUpdatedItems(prev => {
            const newSet = new Set(prev).add(selectedFile);
            logger.debug('updatedItems 업데이트 (파일 편집)', { newSet: Array.from(newSet) });
            return newSet;
          });
          
          // 편집된 파일로 스크롤 (약간의 지연 후)
          setTimeout(() => {
            const element = document.querySelector(`[data-file-path="${selectedFile}"]`);
            if (element) {
              element.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          }, 100);
        }
        
        // 성공 노티피케이션
        addNotification({
          type: 'success',
          title: '파일 저장 완료',
          message: `"${selectedFile?.split('/').pop()}"가 저장되었습니다.`,
          duration: 3000
        });
        
        setIsEditing(false);
      } else {
        addNotification({
          type: 'error',
          title: '저장 실패',
          message: getErrorMessage(response),
          duration: 4000
        });
        throw new Error(`파일 저장 실패: ${getErrorMessage(response)}`);
      }
    } catch (error) {
      logger.error('파일 저장 중 오류', error);
      addNotification({
        type: 'error',
        title: '저장 중 오류',
        message: error instanceof Error ? error.message : '알 수 없는 오류',
        duration: 4000
      });
    } finally {
      timer.end({ selectedFile });
    }
  };

  // 파일/폴더 삭제
  const deleteFileOrFolder = async (path: string) => {
    const fileName = path.split('/').pop() || path;
    if (confirm(`정말로 "${fileName}"를 삭제하시겠습니까?`)) {
      const timer = new PerformanceTimer('파일/폴더 삭제');
      
      try {
        logger.info('파일/폴더 삭제 시도', { path, fileName });
        const response = await fileApi.delete(path);
        
        if (response.success) {
          logger.info('파일/폴더 삭제 성공', { path, fileName });
          
          if (selectedFile === path) {
            setSelectedFile(null);
            setContent('');
          }
          fetchTree();
          alert(`✅ "${fileName}" 삭제 완료!`);
        } else {
          const errorMessage = getErrorMessage(response);
          logger.error('파일/폴더 삭제 실패', { path, fileName, error: errorMessage });
          alert(`❌ 삭제 실패: ${errorMessage}`);
        }
      } catch (error) {
        logger.error('파일/폴더 삭제 중 오류', error, { path, fileName });
        alert(`💥 삭제 중 오류: ${error instanceof Error ? error.message : '알 수 없는 오류'}`);
      } finally {
        timer.end({ path, fileName });
      }
    }
  };

  // 컨텍스트 메뉴 핸들러
  const handleContextMenu = (e: React.MouseEvent, node: FileNode | null = null) => {
    e.preventDefault();
    e.stopPropagation(); // 이벤트 전파 방지
    
    console.log('🚨 handleContextMenu 중복 체크:', {
      이벤트타임스탬프: e.timeStamp,
      노드: node?.name,
      좌표: `${e.clientX},${e.clientY}`,
      현재메뉴상태: contextMenu?.visible ? '있음' : '없음',
      기존메뉴ID: contextMenu?.id
    });
    
    // 기존 메뉴가 있으면 먼저 닫기
    if (contextMenu?.visible) {
      setContextMenu(null);
      // 약간의 지연 후 새 메뉴 표시
      setTimeout(() => {
        showNewContextMenu(e, node);
      }, 10);
      return;
    }
    
    showNewContextMenu(e, node);
  };

  const showNewContextMenu = (e: React.MouseEvent, node: FileNode | null = null) => {
    console.log('🎯 handleContextMenu 호출됨:', { 
      node: node?.name, 
      type: node?.type,
      clientX: e.clientX,
      clientY: e.clientY,
      target: (e.target as HTMLElement)?.className,
      currentTarget: (e.currentTarget as HTMLElement)?.className
    });
    
    // DOM에 존재하는 모든 컨텍스트 메뉴 요소 확인
    console.log('🔍 DOM 컨텍스트 메뉴 검사:', {
      '기존_메뉴_요소_개수': document.querySelectorAll('[class*="context"]').length,
      '기존_팝업_요소_개수': document.querySelectorAll('[class*="popup"]').length,
      '기존_메뉴_요소들': Array.from(document.querySelectorAll('[class*="context"], [class*="menu"], [class*="popup"]')).map(el => ({
        태그: el.tagName,
        클래스: el.className,
        표시여부: window.getComputedStyle(el).display !== 'none',
        위치: el.getBoundingClientRect()
      }))
    });
    
    // 기존 타이머 제거
    if (contextMenuTimeoutRef.current) {
      clearTimeout(contextMenuTimeoutRef.current);
      console.log('🗑️ 기존 타이머 제거됨');
    }
    
    // 즉시 기존 메뉴 닫기
    setContextMenu(null);
    
    // 고유 ID 생성 (카운터 기반)
    menuIdCounterRef.current += 1;
    const menuId = `menu-${e.clientX}-${e.clientY}-${menuIdCounterRef.current}`;
    console.log('🆔 생성된 메뉴 ID:', menuId);
    
    // 새 메뉴 생성 (100ms 지연으로 더 확실한 중복 방지)
    contextMenuTimeoutRef.current = setTimeout(() => {
      console.log('✅ 실제 메뉴 생성:', menuId);
      
      // 위치 계산 디버깅
      const menuHeight = 120;
      const isNearBottom = e.clientY > window.innerHeight - menuHeight - 50;
      console.log('📍 메뉴 위치 계산:', {
        마우스좌표: `${e.clientX}, ${e.clientY}`,
        화면크기: `${window.innerWidth} x ${window.innerHeight}`,
        하단근처여부: isNearBottom,
        계산된위치: isNearBottom 
          ? `${e.clientX}, ${Math.max(e.clientY - menuHeight - 10, 10)}`
          : `${e.clientX}, ${Math.min(e.clientY + 5, window.innerHeight - menuHeight - 10)}`
      });
      
      setContextMenu({
        visible: true,
        x: e.clientX,
        y: e.clientY,
        target: node || null,
        type: node ? (node.type === 'directory' ? 'folder' : 'file') : 'empty',
        id: menuId // 고유 ID 추가
      });
      
      // 메뉴 생성 후 DOM 재검사
      setTimeout(() => {
        // 모든 DOM 요소 중에서 실제 컨텍스트 메뉴 모양을 찾기
        const allElements = Array.from(document.querySelectorAll('*'));
        const menuLikeElements = allElements.filter(el => {
          const rect = el.getBoundingClientRect();
          const style = window.getComputedStyle(el);
          
          // 컨텍스트 메뉴 같은 특성을 가진 요소들
          return (
            (style.position === 'fixed' || style.position === 'absolute') &&
            rect.width > 100 && rect.width < 400 &&
            rect.height > 30 && rect.height < 300 &&
            (style.backgroundColor.includes('white') || style.backgroundColor.includes('255, 255, 255')) &&
            style.display !== 'none' &&
            style.visibility !== 'hidden' &&
            style.opacity !== '0'
          );
        });

        console.log('🔍 메뉴생성후 검사:', {
          '총_DOM_요소수': allElements.length,
          '메뉴형_요소수': menuLikeElements.length,
          '메뉴형_요소들': menuLikeElements.map((el, index) => ({
            순번: index + 1,
            태그: el.tagName,
            클래스: el.className,
            ID: el.id,
            크기: `${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`,
            위치: `${Math.round(el.getBoundingClientRect().x)},${Math.round(el.getBoundingClientRect().y)}`,
            배경색: window.getComputedStyle(el).backgroundColor,
            텍스트내용: el.textContent?.substring(0, 30) || 'no text',
            HTML미리보기: el.innerHTML.substring(0, 50),
            부모요소: el.parentElement?.tagName,
            data속성들: Object.fromEntries(Array.from(el.attributes).filter(attr => attr.name.startsWith('data-')).map(attr => [attr.name, attr.value]))
          }))
        });

        // 동일한 위치에 있는 요소들 찾기
        const duplicatePositions = menuLikeElements.reduce((acc, el, index) => {
          const pos = `${Math.round(el.getBoundingClientRect().x)},${Math.round(el.getBoundingClientRect().y)}`;
          if (!acc[pos]) acc[pos] = [];
          acc[pos].push({ index: index + 1, element: el });
          return acc;
        }, {} as Record<string, Array<{ index: number; element: Element }>>);

        const duplicates = Object.entries(duplicatePositions).filter(([, elements]) => elements.length > 1);
        if (duplicates.length > 0) {
          console.log('🚨 중복 위치 발견:', duplicates);
        }
      }, 50);
    }, 100); // 100ms 지연으로 변경
  };

  const renderContextMenu = () => {
    if (!contextMenu?.visible) {
      return null;
    }

    console.log('🎨 renderContextMenu 호출됨 - ID:', contextMenu.id, '(개발모드 double render 정상)');

    const handleClose = () => {
      setContextMenu(null);
    };

    const handleMenuAction = async (action: string) => {
      console.log('🎬 handleMenuAction 호출:', {
        액션: action,
        컨텍스트메뉴: contextMenu,
        타겟: contextMenu?.target,
        타겟타입: contextMenu?.target?.type,
        타겟경로: contextMenu?.target?.path
      });
      
      handleClose();
      
      if (action === 'open' && contextMenu?.target) {
        if (contextMenu.target.type === 'file') {
          loadFile(contextMenu.target.path);
        }
      } else if (action === 'delete' && contextMenu?.target) {
        await deleteFileOrFolder(contextMenu.target.path);
      } else if (action === 'rename' && contextMenu?.target) {
        // 이름 변경 모드 시작
        const currentName = contextMenu.target.name;
        setRenamingItem({
          path: contextMenu.target.path,
          newName: currentName
        });
      } else if (action === 'new-item') {
        const folderPath = contextMenu?.target?.type === 'directory' ? contextMenu.target.path : '';
        setCreateModal({
          isOpen: true,
          mode: 'file',  // 기본값은 파일
          initialPath: folderPath
        });
      }
    };

    // Portal을 사용하여 body에 직접 렌더링하여 중복 방지
    const menuElement = (
      <div
        key={`context-menu-${contextMenu.id}`}
        className="fixed inset-0 z-50"
        onClick={handleClose}
        data-menu-id={contextMenu.id}
      >
        <div 
          className="absolute inset-0" 
          onClick={handleClose}
        />
        
        <div
          className="absolute bg-white rounded-lg shadow-xl py-1 border border-gray-200"
          style={{
            left: (() => {
              // 메뉴 너비를 고려한 좌측 위치 계산
              const menuWidth = 150;
              const maxLeft = window.innerWidth - menuWidth - 10; // 10px 여백
              return Math.min(Math.max(contextMenu.x, 10), maxLeft);
            })(),
            top: (() => {
              // 메뉴 높이를 동적으로 계산하여 위치 결정
              const menuHeight = 120; // 대략적인 메뉴 높이 (버튼 개수에 따라)
              const maxTop = window.innerHeight - menuHeight - 10; // 10px 여백
              const minTop = 10; // 최소 상단 여백
              
              // 마우스 위치가 화면 하단 근처인지 확인
              if (contextMenu.y > window.innerHeight - menuHeight - 50) {
                // 하단 근처면 마우스 위쪽에 표시 (더 가깝게)
                return Math.max(contextMenu.y - menuHeight - 10, minTop);
              } else {
                // 충분한 공간이 있으면 마우스 바로 아래에 표시
                return Math.min(contextMenu.y + 5, maxTop);
              }
            })(),
            zIndex: 9999,
            width: '150px',
            maxWidth: '150px'
          }}
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
          }}
          data-menu-content={contextMenu.id}
        >
          {contextMenu.type === 'file' && (
            <>
              <button
                onClick={() => handleMenuAction('open')}
                className="w-full text-left px-3 py-2 text-sm hover:bg-gray-100 flex items-center gap-2"
              >
                📄 열기
              </button>
              <hr className="my-1 border-gray-200" />
              <button
                onClick={() => handleMenuAction('rename')}
                className="w-full text-left px-3 py-2 text-sm hover:bg-gray-100 flex items-center gap-2"
              >
                ✏️ 이름 변경
              </button>
              <hr className="my-1 border-gray-200" />
              <button
                onClick={() => handleMenuAction('delete')}
                className="w-full text-left px-3 py-2 text-sm hover:bg-red-50 text-red-600 flex items-center gap-2"
              >
                🗑️ 삭제
              </button>
            </>
          )}
          
          {contextMenu.type === 'folder' && (
            <>
              <button
                onClick={() => handleMenuAction('new-item')}
                className="w-full text-left px-3 py-2 text-sm hover:bg-gray-100 flex items-center gap-2"
              >
                ➕ 새로 만들기
              </button>
              <hr className="my-1 border-gray-200" />
              <button
                onClick={() => handleMenuAction('rename')}
                className="w-full text-left px-3 py-2 text-sm hover:bg-gray-100 flex items-center gap-2"
              >
                ✏️ 이름 변경
              </button>
              <hr className="my-1 border-gray-200" />
              <button
                onClick={() => handleMenuAction('delete')}
                className="w-full text-left px-3 py-2 text-sm hover:bg-red-50 text-red-600 flex items-center gap-2"
              >
                🗑️ 삭제
              </button>
            </>
          )}
          
          {contextMenu.type === 'empty' && (
            <>
              <button
                onClick={() => handleMenuAction('new-item')}
                className="w-full text-left px-3 py-2 text-sm hover:bg-gray-100 flex items-center gap-2"
              >
                ➕ 새로 만들기
              </button>
            </>
          )}
        </div>
      </div>
    );

    return menuElement;
  };

  // 컨텍스트 메뉴 닫기 (사용하지 않음, 호환성을 위해 유지)
  // const closeContextMenu = () => {
  //   setContextMenu(null);
  // };

  const deleteFile = async () => {
    if (!selectedFile || !confirm('정말 삭제하시겠습니까?')) return;
    
    const response = await fileApi.delete(selectedFile);
    if (response.success) {
      setSelectedFile(null);
      setContent('');
      fetchTree();
    } else {
      alert(`삭제 실패: ${getErrorMessage(response)}`);
    }
  };

  // 최초 초기화 시에만 fetchTree 호출
  useEffect(() => { 
    fetchTree();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // 빈 의존성 배열로 최초 한 번만 실행 - 의도적으로 fetchTree 제외

  // SSE 실시간 파일 변화 감지는 별도 useEffect로 분리
  useEffect(() => {
    const eventSource = new EventSource('/api/watch');
    
    eventSource.onmessage = (event) => {
      const data = JSON.parse(event.data);
      console.log('📡 파일 변화 감지:', data);
      
      if (data.type !== 'connected') {
        // 파일 변화가 감지되면 서비스 레이어로 트리를 새로고침
        refreshFileTree();
      }
    };
    
    eventSource.onerror = (error) => {
      console.error('📡 SSE 연결 오류:', error);
    };

    return () => {
      eventSource.close();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // 빈 의존성 배열로 SSE 연결도 최초 한 번만 - 의도적으로 refreshFileTree 제외

  // 트리 데이터 로드 후 README.md가 있으면 자동으로 로드
  useEffect(() => {
    if (files.length > 0 && !selectedFile) {
      const readme = files.find(node => node.name === 'README.md' && node.type === 'file');
      if (readme) {
        loadFile(readme.path);
      }
    }
  }, [files, selectedFile, loadFile]);

  // 컨텍스트 메뉴 외부 클릭시 닫기
  useEffect(() => {
    const handleClickOutside = () => {
      if (contextMenu?.visible) {
        setContextMenu(null);
      }
    };

    const handleGlobalContextMenu = (e: Event) => {
      // 컨텍스트 메뉴가 있는 영역에서는 기본 브라우저 컨텍스트 메뉴 방지
      const target = e.target as Element;
      if (target.closest('.tree-container')) {
        e.preventDefault();
      }
    };

    document.addEventListener('click', handleClickOutside);
    document.addEventListener('contextmenu', handleGlobalContextMenu);
    
    return () => {
      document.removeEventListener('click', handleClickOutside);
      document.removeEventListener('contextmenu', handleGlobalContextMenu);
    };
  }, [contextMenu]);

  // 컴포넌트 언마운트 시 타이머 정리
  useEffect(() => {
    return () => {
      if (contextMenuTimeoutRef.current) {
        clearTimeout(contextMenuTimeoutRef.current);
      }
    };
  }, []);

  // 키보드 단축키 처리
  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      // Ctrl+F: 트리 내 검색 박스 포커스
      if (e.ctrlKey && e.key === 'f') {
        e.preventDefault();
        const searchInput = document.querySelector('input[placeholder="트리 내 검색..."]') as HTMLInputElement;
        if (searchInput) {
          searchInput.focus();
          searchInput.select();
        }
      }
      
      // Ctrl+N: 새 문서 생성 박스 포커스
      if (e.ctrlKey && e.key === 'n') {
        e.preventDefault();
        const newFileInput = document.querySelector('input[placeholder="새 문서 이름"]') as HTMLInputElement;
        if (newFileInput) {
          newFileInput.focus();
          newFileInput.select();
        }
      }
      
      // Esc: 편집 모드 종료
      if (e.key === 'Escape') {
        if (isEditing) {
          setIsEditing(false);
        }
      }
    };

    document.addEventListener('keydown', handleKeyPress);
    return () => document.removeEventListener('keydown', handleKeyPress);
  }, [isEditing]);

  return (
    <div 
      className="flex h-screen bg-gray-50"
      onContextMenu={(e) => {
        // 전역 브라우저 컨텍스트 메뉴 완전 차단
        e.preventDefault();
      }}
    >
      {/* 리사이저블 사이드바 */}
      <div className="flex">
        <div 
          className="tree-container border-r bg-white p-6 flex flex-col overflow-hidden group"
          style={{ 
            width: `${sidebarWidth}px`,
            minWidth: `${sidebarWidth}px`,
            maxWidth: `${sidebarWidth}px`
          }}
        >
          <h2 className="text-lg font-semibold mb-4">📁 문서 트리</h2>
          
          {/* 파일/폴더 생성 버튼 */}
          <div className="mb-4 flex gap-2">
            <Button 
              onClick={() => setCreateModal({ isOpen: true, mode: 'file', initialPath: '' })}
              className="flex-1 text-sm py-2 bg-green-500 hover:bg-green-600 flex items-center justify-center gap-2 rounded-md"
            >
              <span className="text-lg">➕</span>
              새로 만들기
            </Button>
            <Button
              onClick={() => {
                console.log('새 항목 및 수정 항목 표시 지우기');
                setNewlyCreatedItems(new Set());
                setUpdatedItems(new Set());
              }}
              className="w-10 h-10 p-0 bg-gray-200 hover:bg-gray-300 flex items-center justify-center rounded-md"
              title="새 항목 및 수정 항목 표시 지우기"
              disabled={newlyCreatedItems.size === 0 && updatedItems.size === 0}
            >
              🔄
            </Button>
          </div>
          
          {/* 파일 트리 - TreeComponent 사용 */}
          <div 
            className="border border-gray-200 rounded-md bg-gray-50 flex-1 overflow-hidden min-h-0"
            id="tree-container"
            style={{
              width: '100%',
              maxWidth: '100%'
            }}
          >
            <TreeComponent
              treeData={files}
              selectedFile={selectedFile}
              onFileSelect={handleFileSelect}
              showSearch={true}
              searchPlaceholder="트리 내 검색..."
              showExpandCollapseButtons={true}
              defaultExpanded={false}
              expandedFolders={expandedFolders}
              onExpandedFoldersChange={setExpandedFolders}
              enableContextMenu={true}
              onContextMenu={handleContextMenu}
              showOnlyFolders={false}
              showFileIcons={true}
              newlyCreatedItems={newlyCreatedItems}
              updatedItems={updatedItems}
              renamingItem={renamingItem}
              onRename={async (oldPath: string, newName: string) => {
                await renameItem(oldPath, newName);
                setRenamingItem(null);
              }}
              onCancelRename={() => setRenamingItem(null)}
              onRenamingNameChange={(newName: string) => {
                if (renamingItem) {
                  setRenamingItem({ ...renamingItem, newName });
                }
              }}
              height="100%"
              className="overflow-x-auto"
            />
          </div>
        </div>
        
        {/* 리사이저 핸들 */}
        <div 
          className="w-1 bg-gray-200 hover:bg-blue-300 cursor-col-resize flex items-center justify-center relative group transition-colors"
          onMouseDown={handleMouseDown}
        >
          <div className="w-0.5 h-10 bg-gray-400 group-hover:bg-blue-600 transition-colors rounded-full opacity-60 group-hover:opacity-100">
          </div>
        </div>
      </div>

      <div className="flex-1 flex flex-col overflow-hidden p-6">
        <Card className="flex-1 flex flex-col overflow-hidden rounded-md">
          {selectedFile ? (
            <>
              <div className="px-6 pt-6 pb-4 border-b border-gray-200 flex-shrink-0">
                <div className="text-xs text-gray-500 font-mono mb-1">
                  📍 {selectedFile}
                </div>
                <div className="flex justify-between items-center">
                  <h1 className="text-2xl font-bold">
                    {selectedFile?.split('/').pop()?.replace('.md', '') || '문서'}
                  </h1>
                  <div className="flex gap-2">
                    {isEditing ? (
                      <>
                        <Button onClick={saveFile} className="rounded-md">💾 저장</Button>
                        <Button variant="secondary" onClick={() => setIsEditing(false)} className="rounded-md">❌ 취소</Button>
                      </>
                    ) : (
                      <>
                        <Button variant="outline" onClick={() => setIsEditing(true)} className="rounded-md">✏️ 편집</Button>
                        <Button variant="destructive" onClick={deleteFile} className="rounded-md">🗑️ 삭제</Button>
                      </>
                    )}
                  </div>
                </div>
              </div>
              
              <div className="flex-1 overflow-hidden">
                {isEditing ? (
                  <div className="p-6 h-full">
                    <textarea
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      className="w-full h-full border p-4 rounded-md font-mono text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="마크다운 내용을 입력하세요..."
                    />
                  </div>
                ) : (
                  <div className="p-6 h-full overflow-y-auto">
                    <div className="prose max-w-none"
                      style={{
                        maxHeight: '100%'
                      }}
                    >
                      <ReactMarkdown 
                        remarkPlugins={[remarkGfm]}
                        components={{
                          // 내부 링크 처리를 위한 커스텀 링크 컴포넌트
                          a: ({ href, children, ...props }) => {
                            // .md 파일 링크인 경우 내부 네비게이션으로 처리
                            if (href && isMarkdownFile(href)) {
                              return (
                                <button
                                  className="text-blue-600 underline hover:text-blue-800"
                                  onClick={() => {
                                    loadFile(href);
                                  }}
                                >
                                  {children}
                                </button>
                              );
                            }
                            return <a href={href} {...props}>{children}</a>;
                          }
                        }}
                      >
                        {content}
                      </ReactMarkdown>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center">
              <p className="text-gray-500 text-lg">왼쪽에서 문서를 선택하거나 새로 만드세요.</p>
            </div>
          )}
        </Card>
      </div>

      {/* 컨텍스트 메뉴 */}
      {contextMenu?.visible && (
        <div key={contextMenu.id}>
          {renderContextMenu()}
        </div>
      )}

      {/* 파일/폴더 생성 모달 */}
      {createModal.isOpen && (
        <CreateFileModal
          isOpen={createModal.isOpen}
          mode={createModal.mode}
          initialPath={createModal.initialPath}
          treeData={files}
          onConfirm={handleCreateFromModal}
          onClose={() => setCreateModal({ isOpen: false, mode: 'file', initialPath: '' })}
        />
      )}

      {/* 메시지 모달 */}
      <MessageModal
        isOpen={messageState.isOpen}
        type={messageState.type}
        title={messageState.title}
        message={messageState.message}
        details={messageState.details}
        confirmText={messageState.confirmText}
        cancelText={messageState.cancelText}
        showCancel={messageState.showCancel}
        onConfirm={messageState.onConfirm || (() => {})}
        onCancel={messageState.onCancel}
        onClose={hideMessage}
      />

      {/* 노티피케이션 */}
      <NotificationContainer />
    </div>
  );
}

export default function WikiPageWrapper() {
  return (
    <NotificationProvider>
      <WikiPage />
    </NotificationProvider>
  );
}
