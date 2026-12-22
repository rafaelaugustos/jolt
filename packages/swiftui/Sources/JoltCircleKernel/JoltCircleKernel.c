#include "JoltCircleKernel.h"
#include "JoltCircleMath.h"
#include <stdlib.h>

struct JoltCircleKernel { JoltCircleState world; };

static JoltCircle *JoltCircleBodyAt(JoltCircleKernel *kernel, int body) {
    return body >= 0 && body < kernel->world.count ? &kernel->world.bodies[body] : NULL;
}

JoltCircleKernel *JoltCircleKernelCreate(int count, double width, double height) {
    if (count < 1 || count > JOLT_CIRCLE_LIMIT) return NULL;
    JoltCircleKernel *kernel = calloc(1, sizeof(JoltCircleKernel));
    if (!kernel) return NULL;
    kernel->world.count = count;
    kernel->world.width = width;
    kernel->world.height = height;
    for (int i = 0; i < count; i++) {
        kernel->world.bodies[i].r = 12;
        kernel->world.bodies[i].m = 1;
    }
    return kernel;
}
void JoltCircleKernelFree(JoltCircleKernel *kernel) { free(kernel); }

void JoltCircleKernelConfigure(JoltCircleKernel *kernel, double gx, double gy, double restitution, double damping) {
    kernel->world.gx = gx;
    kernel->world.gy = gy;
    kernel->world.restitution = restitution;
    kernel->world.damping = damping;
}
void JoltCircleKernelPlace(JoltCircleKernel *kernel, int body, double x, double y, double vx, double vy) {
    JoltCircle *b = JoltCircleBodyAt(kernel, body);
    if (!b) return;
    b->x = x; b->y = y; b->vx = vx; b->vy = vy;
    b->snap.active = b->snap.previousActive = false;
    b->released = false;
}
void JoltCircleKernelShape(JoltCircleKernel *kernel, int body, double radius, double mass) {
    JoltCircle *b = JoltCircleBodyAt(kernel, body);
    if (b) { b->r = radius; b->m = mass; }
}
void JoltCircleKernelSpringDrag(JoltCircleKernel *kernel, int body, double length, double stiffness, double damping) {
    JoltCircle *b = JoltCircleBodyAt(kernel, body);
    if (b) b->drag = (JoltCircleAttachment){true, 0, 0, length, stiffness, damping};
}
void JoltCircleKernelSnapPoints(JoltCircleKernel *kernel, int body, const double *points, int count, double stiffness, double damping, double projection) {
    JoltCircle *b = JoltCircleBodyAt(kernel, body);
    if (!b || count < 0 || count > JOLT_CIRCLE_SNAP_LIMIT) return;
    b->snap.count = count;
    for (int i = 0; i < count; i++) {
        b->snap.u[i] = points[i * 2] / kernel->world.width;
        b->snap.v[i] = points[i * 2 + 1] / kernel->world.height;
    }
    b->snap.stiffness = stiffness;
    b->snap.damping = damping;
    b->snap.projection = projection;
}
void JoltCircleKernelAttach(JoltCircleKernel *kernel, int body, bool enabled, double x, double y, double length, double stiffness, double damping) {
    if (JoltCircleBodyAt(kernel, body)) JoltCircleAttach(&kernel->world, body, enabled, x, y, length, stiffness, damping);
}
bool JoltCircleKernelAnchor(const JoltCircleKernel *kernel, int body, double *x, double *y) {
    if (body < 0 || body >= kernel->world.count) return false;
    const JoltCircleAttachment *a = &kernel->world.bodies[body].attachment;
    if (!a->enabled) return false;
    *x = a->u * kernel->world.width;
    *y = a->v * kernel->world.height;
    return true;
}
void JoltCircleKernelSpring(JoltCircleKernel *kernel, int slot, bool enabled, int a, int b, double length, double stiffness, double damping) {
    if (slot < 0 || slot >= JOLT_CIRCLE_SPRING_LIMIT) return;
    if (enabled && (!JoltCircleBodyAt(kernel, a) || !JoltCircleBodyAt(kernel, b))) return;
    kernel->world.springs[slot] = (JoltBodySpring){enabled, a, b, length, stiffness, damping};
    JoltCircleWake(&kernel->world);
}

bool JoltCircleKernelFits(JoltCircleKernel *kernel, double width, double height) { return JoltCircleFits(&kernel->world, width, height); }
void JoltCircleKernelResize(JoltCircleKernel *kernel, double width, double height) { JoltCircleResize(&kernel->world, width, height); }
void JoltCircleKernelSeparate(JoltCircleKernel *kernel) { JoltCircleContacts(&kernel->world, false, 64); }
void JoltCircleKernelWake(JoltCircleKernel *kernel) { JoltCircleWake(&kernel->world); }
void JoltCircleKernelStep(JoltCircleKernel *kernel, int steps) {
    for (int i = 0; i < steps && !kernel->world.sleeping; i++) JoltCircleStep(&kernel->world);
}

void JoltCircleKernelDrag(JoltCircleKernel *kernel, int body, double x, double y) {
    if (JoltCircleBodyAt(kernel, body)) JoltCircleDrag(&kernel->world, body, x, y);
}
void JoltCircleKernelRelease(JoltCircleKernel *kernel, int body, double vx, double vy) {
    if (JoltCircleBodyAt(kernel, body)) JoltCircleRelease(&kernel->world, body, vx, vy);
}
void JoltCircleKernelCancel(JoltCircleKernel *kernel, int body) {
    if (JoltCircleBodyAt(kernel, body)) JoltCircleCancel(&kernel->world, body);
}
void JoltCircleKernelSnapTo(JoltCircleKernel *kernel, int body, int index) {
    if (JoltCircleBodyAt(kernel, body)) JoltCircleSnapTo(&kernel->world, body, index);
}
void JoltCircleKernelImpulse(JoltCircleKernel *kernel, int body, double x, double y) {
    JoltCircle *b = JoltCircleBodyAt(kernel, body);
    if (!b) return;
    b->vx += x / b->m;
    b->vy += y / b->m;
    JoltCircleLimitVelocity(b);
    JoltCircleWake(&kernel->world);
}

JoltCircleSample JoltCircleKernelSample(const JoltCircleKernel *kernel, int body) {
    if (body < 0 || body >= kernel->world.count) return (JoltCircleSample){.snap = -1};
    const JoltCircle *b = &kernel->world.bodies[body];
    return (JoltCircleSample){b->x, b->y, b->vx, b->vy, b->tx, b->ty, b->held, b->snap.active ? b->snap.index : -1};
}
bool JoltCircleKernelSleeping(const JoltCircleKernel *kernel) { return kernel->world.sleeping; }
unsigned long JoltCircleKernelSteps(const JoltCircleKernel *kernel) { return kernel->world.steps; }
unsigned long JoltCircleKernelContacts(const JoltCircleKernel *kernel) { return kernel->world.contacts; }
