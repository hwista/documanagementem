'use client';

import React, { useState, useCallback, useRef } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useWikiContext } from '@/contexts/WikiContext';
import TreeComponent from '@/components/TreeComponent';
import CreateFileModal from '@/components/CreateFileModal';
import { useMessage } from '@/hooks/useMessage';
import { logger } from '@/utils/errorUtils';
import type { FileNode } from '@/types';
import { WikiSidebarProps } from '@/types/components';

// 컴포넌트 외부에서 재귀 함수 정의
const findNodeByPath = (nodes: FileNode[], targetPath: string): FileNode | null => {
  for (const node of nodes) {
    if (node.path === targetPath) {
      return node;
    }
    if (node.children) {
      const found = findNodeByPath(node.children, targetPath);
      if (found) return found;
    }
  }
  return null;
};

const WikiSidebar: React.FC<WikiSidebarProps> = ({
  width,
  className = ""
}) => {
  // Context에서 상태와 액션 가져오기
  const {
    files,
    selectedFile,
    expandedFolders,
    contextMenu,
    createModal,
    newlyCreatedItems,
    updatedItems,
    renamingItem,
    
    // 액션들
    setSelectedFile,
    setExpandedFolders,
    setContextMenu,
    setCreateModal,
    refreshFileTree,
    setRenamingItem,
    loadFile,
    createFile,
    deleteFile,
    renameFile,
    addUpdatedItem,
    showNotification
  } = useWikiContext();

  // 메시지 처리 hook
  const { showError } = useMessage();

  // 로컬 상태
  const [searchQuery, setSearchQuery] = useState('');
  
  // Refs
  const menuIdCounterRef = useRef(0);
  const contextMenuTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // 파일 선택 핸들러
  const handleFileSelect = useCallback(async (path: string) => {
    logger.info('파일 선택됨', { path });
    
    // 디렉토리인 경우 폴더 확장/축소만 처리
    const node = findNodeByPath(files, path);
    if (node?.type === 'directory') {
      const newExpanded = new Set(expandedFolders);
      if (expandedFolders.has(path)) {
        newExpanded.delete(path);
      } else {
        newExpanded.add(path);
      }
      setExpandedFolders(newExpanded);
      return;
    }

    // 파일인 경우 선택하고 로드
    if (node?.type === 'file') {
      setSelectedFile(path);
      await loadFile(path);
    }
  }, [files, expandedFolders, setExpandedFolders, setSelectedFile, loadFile]);

  // 컨텍스트 메뉴 표시 함수
  const showNewContextMenu = useCallback((e: React.MouseEvent, node: FileNode | null = null) => {
    const menuId = `menu-${++menuIdCounterRef.current}`;
    
    // 이전 타이머 정리
    if (contextMenuTimeoutRef.current) {
      clearTimeout(contextMenuTimeoutRef.current);
    }

    const menuType = node 
      ? (node.type === 'directory' ? 'folder' : 'file')
      : 'empty';

    const newContextMenu = {
      visible: true,
      x: e.clientX,
      y: e.clientY,
      target: node,
      type: menuType as 'file' | 'folder' | 'empty',
      id: menuId,
      isRendering: true
    };

    setContextMenu(newContextMenu);
    
    // 렌더링 플래그 제거
    contextMenuTimeoutRef.current = setTimeout(() => {
      setContextMenu(null);
    }, 100);

    logger.debug('컨텍스트 메뉴 표시', { menuId, type: newContextMenu.type });
  }, [setContextMenu]);

  // 컨텍스트 메뉴 핸들러
  const handleContextMenu = useCallback((e: React.MouseEvent, node: FileNode | null = null) => {
    e.preventDefault();
    e.stopPropagation();
    
    logger.debug('컨텍스트 메뉴 호출', { node: node?.path || 'empty', x: e.clientX, y: e.clientY });
    
    // 기존 메뉴가 있으면 닫기
    if (contextMenu?.visible) {
      setContextMenu(null);
      setTimeout(() => {
        showNewContextMenu(e, node);
      }, 50);
      return;
    }
    
    showNewContextMenu(e, node);
  }, [contextMenu, setContextMenu, showNewContextMenu]);

  // 컨텍스트 메뉴 닫기
  const closeContextMenu = useCallback(() => {
    setContextMenu(null);
    if (contextMenuTimeoutRef.current) {
      clearTimeout(contextMenuTimeoutRef.current);
      contextMenuTimeoutRef.current = null;
    }
  }, [setContextMenu]);

  // 파일/폴더 생성 핸들러
  const handleCreate = useCallback((type: 'file' | 'folder', parentPath?: string) => {
    closeContextMenu();
    setCreateModal({
      isOpen: true,
      mode: type,
      initialPath: parentPath || ''
    });
  }, [closeContextMenu, setCreateModal]);

  // 삭제 핸들러
  const handleDelete = useCallback(async (path: string) => {
    closeContextMenu();
    
    const confirmDelete = window.confirm(
      `정말로 "${path}"를 삭제하시겠습니까?\n이 작업은 되돌릴 수 없습니다.`
    );
    
    if (confirmDelete) {
      try {
        await deleteFile(path);
        showNotification('항목이 삭제되었습니다.', 'success');
      } catch (error) {
        showNotification(
          error instanceof Error ? error.message : '삭제 중 오류가 발생했습니다.',
          'error'
        );
      }
    }
  }, [closeContextMenu, deleteFile, showNotification]);

  // 이름 변경 시작
  const handleRenameStart = useCallback((path: string, currentName: string) => {
    closeContextMenu();
    setRenamingItem({
      path,
      newName: currentName
    });
  }, [closeContextMenu, setRenamingItem]);

  // 이름 변경 완료
  const handleRenameComplete = useCallback(async (oldPath: string, newName: string) => {
    try {
      const pathParts = oldPath.split('/');
      pathParts[pathParts.length - 1] = newName;
      const newPath = pathParts.join('/');
      
      await renameFile(oldPath, newPath);
      setRenamingItem(null);
      
      // 업데이트된 항목으로 표시 (새로운 경로로)
      addUpdatedItem(newPath);
      
      showNotification('이름이 변경되었습니다.', 'success');
    } catch (error) {
      showNotification(
        error instanceof Error ? error.message : '이름 변경 중 오류가 발생했습니다.',
        'error'
      );
    }
  }, [renameFile, setRenamingItem, addUpdatedItem, showNotification]);

  // 이름 변경 취소
  const handleRenameCancel = useCallback(() => {
    setRenamingItem(null);
  }, [setRenamingItem]);

  // 이름 변경 중 이름 업데이트
  const handleRenamingNameChange = useCallback((newName: string) => {
    if (renamingItem) {
      setRenamingItem({ ...renamingItem, newName });
    }
  }, [renamingItem, setRenamingItem]);

  // 모달에서 파일/폴더 생성 처리
  const handleCreateFromModal = useCallback(async (params: {
    name: string;
    extension: string;
    path: string;
    type: 'file' | 'folder';
  }) => {
    console.log('🚀 handleCreateFromModal 시작:', params);
    try {
      console.log('📝 createFile 호출 전');
      await createFile(params);
      console.log('✅ createFile 성공 - catch 블록 실행되지 않음');
      
      // 성공 시에도 모달을 자동으로 닫지 않음
      console.log('📢 showNotification 호출:', showNotification);
      showNotification(
        `${params.type === 'file' ? '파일' : '폴더'}이 생성되었습니다.`,
        'success'
      );
      console.log('✅ showNotification 호출 완료');
    } catch (error) {
      console.error('❌ catch 블록 실행됨 - createFile 실패:', error);
      console.error('❌ 에러 타입:', typeof error);
      console.error('❌ 에러 instanceof Error:', error instanceof Error);
      
      // 실패 시 상세한 에러 메시지 표시
      console.log('📢 showError 호출:', showError);
      showError('생성 실패', {
        title: `${params.type === 'file' ? '파일' : '폴더'} 생성 실패`,
        details: error instanceof Error ? error.message : '알 수 없는 오류가 발생했습니다.'
      });
      console.log('✅ showError 호출 완료');
      // CreateFileModal에서도 에러를 받을 수 있도록 다시 throw
      throw error;
    }
    console.log('🏁 handleCreateFromModal 종료');
  }, [createFile, showNotification, showError]);

  // 검색 필터링
  const filteredFiles = React.useMemo(() => {
    if (!searchQuery.trim()) return files;
    
    const filterNodes = (nodes: FileNode[]): FileNode[] => {
      return nodes.reduce<FileNode[]>((acc, node) => {
        const matchesSearch = node.name.toLowerCase().includes(searchQuery.toLowerCase());
        let filteredChildren: FileNode[] = [];
        
        if (node.children) {
          filteredChildren = filterNodes(node.children);
        }
        
        // 노드 자체가 매치되거나 하위에 매치되는 항목이 있으면 포함
        if (matchesSearch || filteredChildren.length > 0) {
          acc.push({
            ...node,
            children: filteredChildren.length > 0 ? filteredChildren : node.children
          });
        }
        
        return acc;
      }, []);
    };
    
    return filterNodes(files);
  }, [files, searchQuery]);

  // 전체 확장/축소
  const handleExpandAll = useCallback(() => {
    const allFolders = new Set<string>();
    
    const addAllFolders = (nodes: FileNode[]) => {
      nodes.forEach(node => {
        if (node.type === 'directory') {
          allFolders.add(node.path);
          if (node.children) {
            addAllFolders(node.children);
          }
        }
      });
    };
    
    addAllFolders(files);
    setExpandedFolders(allFolders);
  }, [files, setExpandedFolders]);

  const handleCollapseAll = useCallback(() => {
    setExpandedFolders(new Set());
  }, [setExpandedFolders]);

  // 배경 클릭으로 컨텍스트 메뉴 닫기
  const handleBackgroundClick = useCallback(() => {
    closeContextMenu();
  }, [closeContextMenu]);

  return (
    <div 
      className={`flex flex-col bg-gray-50 border-r border-gray-200 ${className}`}
      style={{ width }}
      onClick={handleBackgroundClick}
    >
      {/* 검색 영역 */}
      <div className="p-3 border-b border-gray-200">
        {/* 상단 액션 버튼들 */}
        <div className="flex gap-1 mb-2">
          <Button
            variant="outline"
            onClick={() => setCreateModal({ isOpen: true, mode: 'file', initialPath: '' })}
            className="flex-1 h-9 text-sm"
            title="새 파일/폴더 만들기"
          >
            + 새로 만들기
          </Button>
          <Button
            variant="outline"
            onClick={() => refreshFileTree()}
            className="w-9 h-9 p-0 text-sm flex items-center justify-center"
            title="새로고침"
          >
            ↻
          </Button>
        </div>
        
        {/* 검색 및 확장/축소 영역 */}
        <div className="flex gap-1">
          <div className="relative flex-1">
            <div className="absolute left-3 top-[45%] transform -translate-y-1/2 text-gray-400 pointer-events-none text-2xl leading-none">
              ⌕
            </div>
            <Input
              type="text"
              placeholder="파일 검색..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 h-9 text-sm"
            />
          </div>
          
          {/* 확장/축소 버튼 - 삼각형 아이콘 사용 */}
          <Button
            variant="outline"
            onClick={handleExpandAll}
            className="w-9 h-9 p-0 flex items-center justify-center"
            title="전체 확장"
          >
            <span className="text-sm leading-none">▼</span>
          </Button>
          <Button
            variant="outline"
            onClick={handleCollapseAll}
            className="w-9 h-9 p-0 flex items-center justify-center"
            title="전체 축소"
          >
            <span className="text-sm leading-none">▶</span>
          </Button>
        </div>
      </div>

      {/* 파일 트리 영역 */}
      <div className="flex-1 overflow-auto">
        <TreeComponent
          treeData={filteredFiles}
          selectedFile={selectedFile}
          onFileSelect={handleFileSelect}
          showSearch={false}
          showExpandCollapseButtons={false}
          expandedFolders={expandedFolders}
          onExpandedFoldersChange={setExpandedFolders}
          enableContextMenu={true}
          onContextMenu={handleContextMenu}
          newlyCreatedItems={newlyCreatedItems}
          updatedItems={updatedItems}
          renamingItem={renamingItem}
          onRename={handleRenameComplete}
          onCancelRename={handleRenameCancel}
          onRenamingNameChange={handleRenamingNameChange}
          className="px-2 pt-0.5"
        />
      </div>

      {/* 컨텍스트 메뉴 */}
      {contextMenu?.visible && (
        <div
          className="fixed bg-white border border-gray-300 rounded shadow-lg py-1 z-50 min-w-[150px]"
          style={{
            left: contextMenu.x,
            top: contextMenu.y,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {contextMenu.type === 'folder' && (
            <>
              <button
                className="w-full px-3 py-2 text-left hover:bg-gray-100 text-sm"
                onClick={() => handleCreate('file', contextMenu.target?.path)}
              >
                📄 새 파일
              </button>
              <button
                className="w-full px-3 py-2 text-left hover:bg-gray-100 text-sm"
                onClick={() => handleCreate('folder', contextMenu.target?.path)}
              >
                📁 새 폴더
              </button>
              <hr className="my-1" />
              <button
                className="w-full px-3 py-2 text-left hover:bg-gray-100 text-sm"
                onClick={() => handleRenameStart(
                  contextMenu.target?.path || '',
                  contextMenu.target?.name || ''
                )}
              >
                ✏️ 이름 변경
              </button>
              <button
                className="w-full px-3 py-2 text-left hover:bg-red-100 text-red-600 text-sm"
                onClick={() => handleDelete(contextMenu.target?.path || '')}
              >
                🗑️ 삭제
              </button>
            </>
          )}
          
          {contextMenu.type === 'file' && (
            <>
              <button
                className="w-full px-3 py-2 text-left hover:bg-gray-100 text-sm"
                onClick={() => handleRenameStart(
                  contextMenu.target?.path || '',
                  contextMenu.target?.name || ''
                )}
              >
                ✏️ 이름 변경
              </button>
              <button
                className="w-full px-3 py-2 text-left hover:bg-red-100 text-red-600 text-sm"
                onClick={() => handleDelete(contextMenu.target?.path || '')}
              >
                🗑️ 삭제
              </button>
            </>
          )}
          
          {contextMenu.type === 'empty' && (
            <>
              <button
                className="w-full px-3 py-2 text-left hover:bg-gray-100 text-sm"
                onClick={() => handleCreate('file')}
              >
                📄 새 파일
              </button>
              <button
                className="w-full px-3 py-2 text-left hover:bg-gray-100 text-sm"
                onClick={() => handleCreate('folder')}
              >
                📁 새 폴더
              </button>
            </>
          )}
        </div>
      )}

      {/* 파일 생성 모달 */}
      <CreateFileModal
        isOpen={createModal.isOpen}
        onClose={() => setCreateModal({ isOpen: false, mode: 'file', initialPath: '' })}
        onConfirm={handleCreateFromModal}
        mode={createModal.mode}
        initialPath={createModal.initialPath}
        treeData={files}
      />
    </div>
  );
};

export default WikiSidebar;