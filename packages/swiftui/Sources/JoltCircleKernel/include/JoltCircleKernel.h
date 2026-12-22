#ifndef JOLT_CIRCLE_KERNEL_H
#define JOLT_CIRCLE_KERNEL_H
#include <stdbool.h>

typedef struct JoltCircleKernel JoltCircleKernel;
typedef struct {
    double x, y, vx, vy, pointerX, pointerY;
    bool held;
    /** Selected snap point, or -1. */
    int snap;
} JoltCircleSample;

JoltCircleKernel *JoltCircleKernelCreate(int count, double width, double height);
void JoltCircleKernelFree(JoltCircleKernel *kernel);
void JoltCircleKernelConfigure(JoltCircleKernel *kernel, double gx, double gy, double restitution, double damping);
void JoltCircleKernelPlace(JoltCircleKernel *kernel, int body, double x, double y, double vx, double vy);
void JoltCircleKernelShape(JoltCircleKernel *kernel, int body, double radius, double mass);
void JoltCircleKernelSpringDrag(JoltCircleKernel *kernel, int body, double length, double stiffness, double damping);
void JoltCircleKernelSnapPoints(JoltCircleKernel *kernel, int body, const double *points, int count, double stiffness, double damping, double projection);
void JoltCircleKernelAttach(JoltCircleKernel *kernel, int body, bool enabled, double x, double y, double length, double stiffness, double damping);
/** Anchor of a body's attachment in the current bounds; false without one. */
bool JoltCircleKernelAnchor(const JoltCircleKernel *kernel, int body, double *x, double *y);
void JoltCircleKernelSpring(JoltCircleKernel *kernel, int slot, bool enabled, int a, int b, double length, double stiffness, double damping);

bool JoltCircleKernelFits(JoltCircleKernel *kernel, double width, double height);
void JoltCircleKernelResize(JoltCircleKernel *kernel, double width, double height);
/** Separates overlapping bodies without changing velocities. */
void JoltCircleKernelSeparate(JoltCircleKernel *kernel);
void JoltCircleKernelWake(JoltCircleKernel *kernel);
/** Runs up to `steps` fixed 1/240 s steps and stops early when the world falls asleep. */
void JoltCircleKernelStep(JoltCircleKernel *kernel, int steps);

void JoltCircleKernelDrag(JoltCircleKernel *kernel, int body, double x, double y);
void JoltCircleKernelRelease(JoltCircleKernel *kernel, int body, double vx, double vy);
void JoltCircleKernelCancel(JoltCircleKernel *kernel, int body);
void JoltCircleKernelSnapTo(JoltCircleKernel *kernel, int body, int index);
void JoltCircleKernelImpulse(JoltCircleKernel *kernel, int body, double x, double y);

JoltCircleSample JoltCircleKernelSample(const JoltCircleKernel *kernel, int body);
bool JoltCircleKernelSleeping(const JoltCircleKernel *kernel);
unsigned long JoltCircleKernelSteps(const JoltCircleKernel *kernel);
unsigned long JoltCircleKernelContacts(const JoltCircleKernel *kernel);
#endif
