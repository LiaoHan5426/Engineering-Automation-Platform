export declare const qrcodegen: {
  QrCode: {
    Ecc: {
      LOW: unknown
      MEDIUM: unknown
      QUARTILE: unknown
      HIGH: unknown
    }
    encodeSegments(segments: unknown[], ecl: unknown): {
      getModules(): boolean[][]
    }
  }
  QrSegment: {
    makeSegments(text: string): unknown[]
  }
}

export declare const ERROR_LEVEL_MAP: Record<'L' | 'M' | 'Q' | 'H', unknown>
export declare function generatePath(modules: boolean[][], margin?: number): string
