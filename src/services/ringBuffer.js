export class RingBuffer {
  constructor(capacity = 50) {
    if (capacity < 1) throw new Error('RingBuffer capacity must be >= 1');
    this.capacity = capacity;
    this.buffer = new Array(capacity);
    this.head = 0;
    this.count = 0;
  }

  push(item) {
    this.buffer[this.head] = item;
    this.head = (this.head + 1) % this.capacity;
    if (this.count < this.capacity) {
      this.count += 1;
    }
  }

  popPrevious() {
    if (this.count === 0) return null;
    this.head = (this.head - 1 + this.capacity) % this.capacity;
    const item = this.buffer[this.head];
    this.buffer[this.head] = undefined;
    this.count -= 1;
    return item;
  }

  size() {
    return this.count;
  }

  clear() {
    this.buffer.fill(undefined);
    this.head = 0;
    this.count = 0;
  }
}
