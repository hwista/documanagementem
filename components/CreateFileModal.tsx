'use client';

import React, { useState, useEffect } from 'react';
import { FileNode } from '../types/wiki';
import TreeComponent from './TreeComponent';
import MessageModal from './MessageModal';
import { useMessage } from '@/hooks/useMessage';
import { normalizePath } from '@/utils/pathUtils';
import { logger } from '@/utils/errorUtils';

interface CreateFileModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (params: CreateFileParams) => Promise<void>;
  initialPath?: string; // 트리에서 우클릭한 경우 초기 경로
  mode: 'file' | 'folder';
  treeData: FileNode[];
}

interface CreateFileParams {
  name: string;
  extension: string;
  path: string;
  type: 'file' | 'folder';
}

const FILE_EXTENSIONS = [
  { value: 'md', label: 'Markdown (.md)', icon: '📝' },
  { value: 'txt', label: 'Text (.txt)', icon: '📄' },
  { value: 'json', label: 'JSON (.json)', icon: '📋' },
  { value: 'js', label: 'JavaScript (.js)', icon: '🟨' },
  { value: 'ts', label: 'TypeScript (.ts)', icon: '🔷' },
  { value: 'css', label: 'CSS (.css)', icon: '🎨' },
  { value: 'html', label: 'HTML (.html)', icon: '🌐' },
  { value: 'py', label: 'Python (.py)', icon: '🐍' },
];

export default function CreateFileModal({ 
  isOpen, 
  onClose, 
  onConfirm, 
  initialPath = '', 
  mode,
  treeData 
}: CreateFileModalProps) {
  const [fileName, setFileName] = useState('');
  const [selectedExtension, setSelectedExtension] = useState('md');
  const [currentPath, setCurrentPath] = useState(initialPath);
  const [currentMode, setCurrentMode] = useState<'file' | 'folder'>(mode);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  // 메시지 모달 훅
  const { messageState, hideMessage, showError } = useMessage();

  useEffect(() => {
    if (isOpen && !showSuccessModal) {
      // 모달이 열릴 때만 초기화 (성공 모달이 표시중이 아닐 때)
      setTimeout(() => {
        setFileName('');
        setSelectedExtension('md');
        setCurrentPath(initialPath);
        setShowSuccessModal(false);
        setSuccessMessage('');
      }, 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialPath]); // showSuccessModal은 의존성에서 의도적으로 제외

  // showSuccessModal 상태 변화 추적
  useEffect(() => {
    logger.debug('showSuccessModal 상태 변화', { showSuccessModal });
  }, [showSuccessModal]);

  if (!isOpen) return null;

  const handleSubmit = async () => {
    logger.info('CreateFileModal handleSubmit 시작', {
      fileName,
      isDuplicate,
      currentMode,
      selectedExtension,
      currentPath
    });
    
    if (!fileName.trim()) {
      showError('파일명을 입력해주세요.');
      return;
    }

    if (isDuplicate) {
      showError(`이미 같은 이름의 ${currentMode === 'file' ? '파일' : '폴더'}이 존재합니다.`);
      return;
    }

    try {
      logger.info('파일/폴더 생성 시작', { fileName, currentMode, selectedExtension, currentPath });
      
      await onConfirm({
        name: fileName,
        extension: currentMode === 'folder' ? '' : selectedExtension,
        path: currentPath,
        type: currentMode
      });

      logger.info('파일/폴더 생성 성공, 성공 모달 표시');
      logger.debug('showSuccessModal 상태 변경 전', { showSuccessModal });
      
      // 성공 시 성공 모달 표시
      const itemType = currentMode === 'file' ? '파일' : '폴더';
      const createdPath = currentPath ? `${currentPath}/${fullFileName}` : fullFileName;
      const message = `${itemType} "${createdPath}"이(가) 성공적으로 생성되었습니다.`;
      
      logger.debug('설정할 성공 메시지', { message });
      setSuccessMessage(message);
      setShowSuccessModal(true);
      
      logger.debug('showSuccessModal 상태 변경 후: true');
      
      // 입력 필드 초기화 (연속 작업 준비)
      setFileName('');
      setSelectedExtension('md');
      
    } catch (error) {
      logger.error('파일/폴더 생성 실패', error, { 
        fileName, 
        currentMode, 
        selectedExtension, 
        currentPath 
      });
      
      // 실패 시 메시지 모달 표시하고 모달 유지
      const errorDetails = error instanceof Error 
        ? `Error: ${error.name}\nMessage: ${error.message}\nStack: ${error.stack || 'No stack trace available'}`
        : `Type: ${typeof error}\nValue: ${JSON.stringify(error, null, 2)}`;
      
      showError(`${currentMode === 'file' ? '파일' : '폴더'} 생성에 실패했습니다.`, {
        details: errorDetails
      });
    }
    
    logger.info('CreateFileModal handleSubmit 종료');
  };

  const handleContinueWork = () => {
    logger.debug('계속 작업하기 클릭');
    setShowSuccessModal(false);
    // 모달은 열린 상태로 유지되어 연속 작업 가능
  };

  const handleFinishWork = () => {
    logger.debug('작업 종료 클릭');
    setShowSuccessModal(false);
    onClose();
  };

  const handleClose = () => {
    logger.debug('모달 닫기 (X 버튼)');
    onClose();
  };

  const fullFileName = currentMode === 'folder' 
    ? fileName 
    : `${fileName}${selectedExtension ? `.${selectedExtension}` : ''}`;

  // 중복 검사 함수
  const checkDuplicate = () => {
    if (!fileName.trim()) return false;
    
    // 경로 정규화 - 백슬래시를 슬래시로 통일
    const normalizedCurrentPath = normalizePath(currentPath || '');
    const normalizedFullPath = normalizedCurrentPath 
      ? `${normalizedCurrentPath}/${fullFileName}`
      : fullFileName;
    
    const checkInNodes = (nodes: FileNode[]): boolean => {
      return nodes.some(node => {
        // 노드 경로도 정규화
        const normalizedNodePath = normalizePath(node.path);
        
        // 디버깅용 로그
        logger.debug('중복 검사', {
          targetPath: normalizedFullPath,
          nodePath: normalizedNodePath,
          nodeType: node.type,
          targetType: currentMode,
          match: normalizedNodePath === normalizedFullPath && node.type === currentMode
        });
        
        if (normalizedNodePath === normalizedFullPath && node.type === currentMode) return true;
        return node.children ? checkInNodes(node.children) : false;
      });
    };
    
    return checkInNodes(treeData);
  };

  const isDuplicate = checkDuplicate();

  // 폴더 선택 핸들러
  const handleFolderSelect = (path: string) => {
    setCurrentPath(path);
  };

  return (
    <>
      {/* 메인 모달 */}
      {!showSuccessModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl w-[1200px] h-[70vh] flex flex-col">
            {/* 헤더 */}
            <div className="flex items-center justify-between p-4 border-b flex-shrink-0">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                ➕ 새로 만들기
              </h2>
              <button
                onClick={handleClose}
                className="text-gray-400 hover:text-gray-600 text-xl"
              >
                ✕
              </button>
            </div>

        <div className="flex flex-1 min-h-0">
          {/* 왼쪽: 폴더 트리 */}
          <div className="w-1/2 border-r flex flex-col">
            <div className="p-3 border-b bg-gray-50 flex-shrink-0">
              <h3 className="text-sm font-medium text-gray-700">📂 위치 선택</h3>
            </div>
            <div className="flex-1 overflow-hidden flex flex-col">
              {/* TreeComponent로 통합 - 루트 폴더 포함 */}
              <TreeComponent
                treeData={[
                  {
                    name: '루트 폴더',
                    type: 'directory' as const,
                    path: '',
                    children: treeData
                  }
                ]}
                selectedFile={currentPath}
                onFileSelect={handleFolderSelect}
                showSearch={true}
                searchPlaceholder="폴더 검색..."
                showExpandCollapseButtons={true}
                defaultExpanded={true}
                enableContextMenu={false}
                showOnlyFolders={true}
                showFileIcons={true}
                height="100%"
              />
            </div>
          </div>

          {/* 오른쪽: 파일 정보 입력 */}
          <div className="w-1/2 flex flex-col">
            <div className="p-3 border-b bg-gray-50 flex-shrink-0">
              <h3 className="text-sm font-medium text-gray-700">
                📝 항목 정보
              </h3>
            </div>
            <div className="flex-1 overflow-y-auto overflow-x-auto p-4 space-y-4">
              {/* 타입 선택 라디오 버튼 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  🎯 생성할 항목
                </label>
                <div className="flex gap-4">
                  <label className="flex items-center cursor-pointer">
                    <input
                      type="radio"
                      name="createType"
                      value="file"
                      checked={currentMode === 'file'}
                      onChange={(e) => setCurrentMode(e.target.value as 'file' | 'folder')}
                      className="mr-2"
                    />
                    <span className="text-sm">📄 파일</span>
                  </label>
                  <label className="flex items-center cursor-pointer">
                    <input
                      type="radio"
                      name="createType"
                      value="folder"
                      checked={currentMode === 'folder'}
                      onChange={(e) => setCurrentMode(e.target.value as 'file' | 'folder')}
                      className="mr-2"
                    />
                    <span className="text-sm">📁 폴더</span>
                  </label>
                </div>
              </div>

              {/* 현재 경로 표시 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  📍 생성 위치
                </label>
                <div className="p-2 bg-gray-50 rounded border text-sm text-gray-600 overflow-x-auto max-w-full">
                  <div className="whitespace-nowrap">
                    {currentPath || '루트 폴더'}
                  </div>
                </div>
              </div>

              {/* 파일/폴더명 입력 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {currentMode === 'file' ? '📄 파일명' : '📁 폴더명'}
                </label>
                <input
                  type="text"
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  placeholder={currentMode === 'file' ? '파일명을 입력하세요' : '폴더명을 입력하세요'}
                  className={`w-full p-2 border rounded focus:outline-none focus:ring-1 transition-colors ${
                    fileName.trim() && isDuplicate 
                      ? 'border-red-300 focus:ring-red-500 bg-red-50' 
                      : fileName.trim() 
                        ? 'border-green-300 focus:ring-green-500 bg-green-50'
                        : 'border-gray-300 focus:ring-blue-500'
                  }`}
                  autoFocus
                />
                {/* 실시간 검증 메시지 */}
                {!fileName.trim() ? (
                  <div className="mt-1 text-xs flex items-center text-gray-500">
                    <span className="mr-1">ℹ️</span>
                    필수 입력항목입니다
                  </div>
                ) : (
                  <div className={`mt-1 text-xs flex items-center ${
                    isDuplicate ? 'text-red-600' : 'text-green-600'
                  }`}>
                    {isDuplicate ? (
                      <>
                        <span className="mr-1">❌</span>
                        이미 같은 이름의 {currentMode === 'file' ? '파일' : '폴더'}이 존재합니다
                      </>
                    ) : (
                      <>
                        <span className="mr-1">✅</span>
                        사용 가능한 이름입니다
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* 확장자 선택 (파일인 경우만) */}
              {currentMode === 'file' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    🏷️ 파일 형식
                  </label>
                  <select
                    value={selectedExtension}
                    onChange={(e) => setSelectedExtension(e.target.value)}
                    className="w-full p-2 border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    {FILE_EXTENSIONS.map(ext => (
                      <option key={ext.value} value={ext.value}>
                        {ext.icon} {ext.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* 미리보기 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  👀 미리보기
                </label>
                <div className="p-3 rounded border bg-blue-50 border-blue-200">
                  <div className="text-gray-600 mb-1 text-xs">생성될 경로:</div>
                  <div className="font-mono text-blue-700 overflow-x-auto max-w-full">
                    <div className="whitespace-nowrap text-sm">
                      {(() => {
                        // 경로 정규화 - 백슬래시를 슬래시로 통일
                        const normalizedPath = normalizePath(currentPath || '');
                        return normalizedPath ? `${normalizedPath}/${fullFileName}` : fullFileName;
                      })()}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 하단 버튼 */}
        <div className="flex justify-end gap-2 p-4 border-t bg-gray-50 flex-shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 border border-gray-300 text-gray-700 bg-white rounded hover:bg-gray-50 hover:border-gray-400 active:bg-gray-100 transition-all duration-150 shadow-sm hover:shadow-md focus:outline-none focus:ring-2 focus:ring-gray-300 focus:ring-opacity-50"
          >
            취소
          </button>
          <button
            onClick={handleSubmit}
            disabled={!fileName.trim() || isDuplicate}
            title={
              !fileName.trim() 
                ? '이름을 입력해주세요' 
                : isDuplicate 
                  ? '중복된 이름입니다' 
                  : `${currentMode === 'file' ? '파일' : '폴더'} 생성하기`
            }
            className={`px-4 py-2 rounded transition-all duration-150 font-medium ${
              !fileName.trim() || isDuplicate
                ? 'bg-gray-300 text-gray-500 cursor-not-allowed shadow-none'
                : 'bg-blue-500 text-white hover:bg-blue-600 active:bg-blue-700 shadow-sm hover:shadow-md focus:outline-none focus:ring-2 focus:ring-blue-300 focus:ring-opacity-50'
            }`}
          >
            {currentMode === 'file' ? '파일 만들기' : '폴더 만들기'}
          </button>
        </div>
      </div>
    </div>
      )}

      {/* 성공 모달 */}
      {showSuccessModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-60">
          <div className="bg-white rounded-lg shadow-xl p-6 max-w-md w-full mx-4">
            <div className="text-center">
              <div className="text-4xl mb-4">🎉</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                생성 완료!
              </h3>
              <p className="text-sm text-gray-600 mb-6">
                {successMessage}
              </p>
              <div className="flex gap-3 justify-center">
                <button
                  onClick={handleContinueWork}
                  className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 active:bg-blue-700 transition-all duration-150 font-medium shadow-sm hover:shadow-md focus:outline-none focus:ring-2 focus:ring-blue-300 focus:ring-opacity-50"
                >
                  계속 작업하기
                </button>
                <button
                  onClick={handleFinishWork}
                  className="px-4 py-2 border border-gray-300 text-gray-700 bg-white rounded hover:bg-gray-50 hover:border-gray-400 active:bg-gray-100 transition-all duration-150 shadow-sm hover:shadow-md focus:outline-none focus:ring-2 focus:ring-gray-300 focus:ring-opacity-50"
                >
                  작업 종료
                </button>
              </div>
            </div>
          </div>
        </div>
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
    </>
  );
}