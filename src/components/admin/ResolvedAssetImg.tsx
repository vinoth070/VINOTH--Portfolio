import React, { useEffect, useState } from 'react';
import { resolveAssetRef } from '../../lib/localStore';

interface ResolvedAssetImgProps {
  srcRef: string;
  alt: string;
  className?: string;
}

export const ResolvedAssetImg: React.FC<ResolvedAssetImgProps> = ({
  srcRef,
  alt,
  className = '',
}) => {
  const [resolvedUrl, setResolvedUrl] = useState<string>(() =>
    srcRef.startsWith('idb://') ? '' : srcRef
  );

  useEffect(() => {
    let active = true;
    if (!srcRef) {
      setResolvedUrl('');
      return;
    }
    if (!srcRef.startsWith('idb://')) {
      setResolvedUrl(srcRef);
      return;
    }
    resolveAssetRef(srcRef).then(url => {
      if (active) setResolvedUrl(url);
    });
    return () => {
      active = false;
    };
  }, [srcRef]);

  if (!resolvedUrl) {
    return (
      <div
        className={`flex items-center justify-center bg-[#16181c] text-[10px] text-[#D7E2EA]/40 ${className}`}
      >
        ...
      </div>
    );
  }

  return <img src={resolvedUrl} alt={alt} className={className} />;
};
