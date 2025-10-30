'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ImageModalProps } from '@/types/components';

const ImageModal: React.FC<ImageModalProps> = ({
  isOpen,
  onClose,
  onInsert,
  initialAlt = '',
  initialUrl = ''
}) => {
  const [imageAlt, setImageAlt] = useState('');
  const [imageUrl, setImageUrl] = useState('');

  // 모달이 열릴 때마다 초기값 설정
  React.useEffect(() => {
    if (isOpen) {
      setImageAlt(initialAlt);
      setImageUrl(initialUrl);
    }
  }, [isOpen, initialAlt, initialUrl]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (imageAlt.trim() && imageUrl.trim()) {
      onInsert(imageAlt.trim(), imageUrl.trim());
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
      <div className="bg-white rounded-lg shadow-xl p-6 w-96 max-w-90vw">
        <h3 className="text-lg font-semibold mb-4">이미지 삽입</h3>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              이미지 설명 (Alt 텍스트)
            </label>
            <input
              type="text"
              value={imageAlt}
              onChange={(e) => setImageAlt(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="이미지에 대한 설명"
              autoFocus
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              이미지 URL
            </label>
            <input
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="https://example.com/image.jpg"
            />
          </div>
          
          {/* 이미지 미리보기 */}
          {imageUrl && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                미리보기
              </label>
              <div className="border border-gray-300 rounded-md p-2 bg-gray-50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imageUrl}
                  alt={imageAlt || '이미지 미리보기'}
                  className="max-w-full max-h-40 object-contain"
                  onError={(e) => {
                    const target = e.target as HTMLImageElement;
                    target.style.display = 'none';
                  }}
                />
              </div>
            </div>
          )}
          
          <div className="flex justify-end space-x-2 pt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={onClose}
            >
              취소
            </Button>
            <Button
              type="submit"
              disabled={!imageAlt.trim() || !imageUrl.trim()}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              삽입
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ImageModal;