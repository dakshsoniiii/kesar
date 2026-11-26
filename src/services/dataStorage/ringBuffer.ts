// ==========================================
// HPI - High Performance Ring Buffer
// Continuous 200 Hz signal circular buffer with O(1)
// sample insertion and bounded memory consumption.
// ==========================================

import { SignalSample } from '../../types';

export class SignalRingBuffer {
  private capacity: number;
  private buffer: SignalSample[];
  private head: number = 0;
  private count: number = 0;

  constructor(capacity: number = 12000) { // Default 60 seconds at 200 Hz
    this.capacity = capacity;
    this.buffer = new Array(capacity);
  }

  public push(sample: SignalSample): void {
    this.buffer[this.head] = sample;
    this.head = (this.head + 1) % this.capacity;
    if (this.count < this.capacity) {
      this.count++;
    }
  }

  public clear(): void {
    this.head = 0;
    this.count = 0;
  }

  public size(): number {
    return this.count;
  }

  public getCapacity(): number {
    return this.capacity;
  }

  // Returns the latest sample
  public getLatest(): SignalSample | null {
    if (this.count === 0) return null;
    const index = (this.head - 1 + this.capacity) % this.capacity;
    return this.buffer[index];
  }

  // Returns the latest N samples in chronological order
  public getRecent(n: number): SignalSample[] {
    const k = Math.min(n, this.count);
    if (k <= 0) return [];

    const result: SignalSample[] = new Array(k);
    let startIdx = (this.head - k + this.capacity) % this.capacity;

    for (let i = 0; i < k; i++) {
      result[i] = this.buffer[(startIdx + i) % this.capacity];
    }

    return result;
  }

  // Returns samples within a duration window (in seconds)
  public getWindowSeconds(seconds: number, samplingRate: number = 200): SignalSample[] {
    const sampleCount = Math.round(seconds * samplingRate);
    return this.getRecent(sampleCount);
  }

  // Exports all samples in chronological order
  public toArray(): SignalSample[] {
    return this.getRecent(this.count);
  }
}
