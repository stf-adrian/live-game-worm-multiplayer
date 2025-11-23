const FORWARD = 0;
const LEFT = 1;
const RIGHT = 2;
const BACK = 3;

export class LaidibugMovement {
    id: string;
    x: number;
    y: number;
    dir: number; // 0=up,1=right,2=down,3=left
    state: 'moving' | 'paused';
    pauseTime: number;
    zone: { x1: number; y1: number; x2: number; y2: number };

    constructor(id: string, zone: { x1: number; y1: number; x2: number; y2: number }, x: number, y: number) {
        this.id = id;
        this.zone = zone;
        this.x = x;
        this.y = y;
        this.dir = 0;
        this.state = 'moving';
        this.pauseTime = 0;
    }

    step() {
        // --- If paused, just wait ---
        if (this.state === 'paused') {
            this.pauseTime--;
            if (this.pauseTime <= 0) this.state = 'moving';
            return;
        }

        // --- Chance to pause ---
        if (Math.random() < 0.03) {
            this.state = 'paused';
            this.pauseTime = Math.floor(Math.random() * 4) + 1;
            return;
        }

        // --- Choose movement direction like a real bug ---
        let r = Math.random();
        let moveType;
        if (r < 0.65) moveType = FORWARD;
        else if (r < 0.80) moveType = LEFT;
        else if (r < 0.95) moveType = RIGHT;
        else moveType = BACK;

        // Rotate direction
        if (moveType === LEFT) this.dir = (this.dir + 3) % 4;
        if (moveType === RIGHT) this.dir = (this.dir + 1) % 4;
        if (moveType === BACK) this.dir = (this.dir + 2) % 4;

        // Compute next position
        let nx = this.x;
        let ny = this.y;

        if (this.dir === 0) ny--;
        if (this.dir === 1) nx++;
        if (this.dir === 2) ny++;
        if (this.dir === 3) nx--;

        // ----------------------------------------------------------------
        //               NATURAL EDGE AVOIDANCE (IMPORTANT!)
        // ----------------------------------------------------------------

        // If next step goes outside the allowed zone, choose a new direction
        if (nx < this.zone.x1 || nx > this.zone.x2 || ny < this.zone.y1 || ny > this.zone.y2) {

            // 1) try turning left or right instead of the bad direction
            let options = [];

            let leftDir = (this.dir + 3) % 4;
            let rightDir = (this.dir + 1) % 4;

            const valid = (dir: number) => {
                let tx = this.x, ty = this.y;
                if (dir === 0) ty--;
                if (dir === 1) tx++;
                if (dir === 2) ty++;
                if (dir === 3) tx--;
                return (tx >= this.zone.x1 && tx <= this.zone.x2 &&
                        ty >= this.zone.y1 && ty <= this.zone.y2);
            };

            if (valid(leftDir)) options.push(leftDir);
            if (valid(rightDir)) options.push(rightDir);

            // 2) if left/right both invalid, choose back direction
            let backDir = (this.dir + 2) % 4;
            if (options.length === 0 && valid(backDir)) {
                options.push(backDir);
            }

            // 3) If nothing works, don't move at all (rare)
            if (options.length === 0) {
                this.state = 'paused';
                this.pauseTime = 1;
                return;
            }

            // pick one of the valid directions
            if (options.length > 0) {
                this.dir = options[Math.floor(Math.random() * options.length)]!;
            }

            // recompute nx, ny using corrected direction
            nx = this.x;
            ny = this.y;
            if (this.dir === 0) ny = this.y - 1;
            if (this.dir === 1) nx = this.x + 1;
            if (this.dir === 2) ny = this.y + 1;
            if (this.dir === 3) nx = this.x - 1;
        }

        // --- finally apply movement ---
        this.x = nx;
        this.y = ny;
    }

    moveTowards(tx: number, ty: number) {
        // calculate dir towards tx, ty
        const dx = tx - this.x;
        const dy = ty - this.y;
        if (Math.abs(dx) > Math.abs(dy)) {
            this.dir = dx > 0 ? 1 : 3; // right or left
        } else {
            this.dir = dy > 0 ? 2 : 0; // down or up
        }

        // Compute next position
        let nx = this.x;
        let ny = this.y;

        if (this.dir === 0) ny--;
        if (this.dir === 1) nx++;
        if (this.dir === 2) ny++;
        if (this.dir === 3) nx--;

        // Edge avoidance
        if (nx < this.zone.x1 || nx > this.zone.x2 || ny < this.zone.y1 || ny > this.zone.y2) {
            let options = [];

            let leftDir = (this.dir + 3) % 4;
            let rightDir = (this.dir + 1) % 4;

            const valid = (dir: number) => {
                let tx = this.x, ty = this.y;
                if (dir === 0) ty--;
                if (dir === 1) tx++;
                if (dir === 2) ty++;
                if (dir === 3) tx--;
                return (tx >= this.zone.x1 && tx <= this.zone.x2 &&
                        ty >= this.zone.y1 && ty <= this.zone.y2);
            };

            if (valid(leftDir)) options.push(leftDir);
            if (valid(rightDir)) options.push(rightDir);

            let backDir = (this.dir + 2) % 4;
            if (options.length === 0 && valid(backDir)) {
                options.push(backDir);
            }

            if (options.length === 0) {
                return; // don't move
            }

            this.dir = options[Math.floor(Math.random() * options.length)]!;

            // recompute nx, ny
            nx = this.x;
            ny = this.y;
            if (this.dir === 0) ny = this.y - 1;
            if (this.dir === 1) nx = this.x + 1;
            if (this.dir === 2) ny = this.y + 1;
            if (this.dir === 3) nx = this.x - 1;
        }

        this.x = nx;
        this.y = ny;
    }
}