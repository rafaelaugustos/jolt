#ifndef JOLT_GRAPH_EXECUTOR_H
#define JOLT_GRAPH_EXECUTOR_H

/*
 * The interaction executor of platforms/ios/src/JoltInteractionCore.h behind an opaque handle,
 * for Swift. Inputs are indices into the program's inputs, nodes into its values, and events
 * come back as (event, value) pairs.
 */
typedef struct JoltExecutor JoltExecutor;

#ifdef __cplusplus
extern "C" {
#endif

JoltExecutor *JoltExecutorCreate(const double *packed, int count);
void JoltExecutorFree(JoltExecutor *executor);

int JoltExecutorInputCount(const JoltExecutor *executor);
/* 0 for pan, 1 for press. */
int JoltExecutorInputKind(const JoltExecutor *executor, int input);
/* 0 for x, 1 for y, 2 for both. */
int JoltExecutorInputAxis(const JoltExecutor *executor, int input);
int JoltExecutorNodeCount(const JoltExecutor *executor);

void JoltExecutorLocate(JoltExecutor *executor, int input, double x, double y);
void JoltExecutorContact(JoltExecutor *executor, int input, int down, int cancelled);
void JoltExecutorBegin(JoltExecutor *executor, int input);
void JoltExecutorMove(JoltExecutor *executor, int input, double dx, double dy, double vx, double vy);
void JoltExecutorEnd(JoltExecutor *executor, int input, double vx, double vy, int cancelled);
void JoltExecutorPinch(JoltExecutor *executor, int input, double factor, double velocity);
void JoltExecutorRotate(JoltExecutor *executor, int input, double degrees, double velocity);
void JoltExecutorPress(JoltExecutor *executor, int input, int down);
/* App-set target for a drag node; velocity NaN keeps the current one. Returns 0 for other nodes. */
int JoltExecutorTo(JoltExecutor *executor, int node, double target, double velocity, int animated);
void JoltExecutorCancel(JoltExecutor *executor);
void JoltExecutorSetReduced(JoltExecutor *executor, int reduced);

/* Steps every value by `seconds` and returns whether anything still moves. */
int JoltExecutorStep(JoltExecutor *executor, double seconds);
int JoltExecutorMoving(const JoltExecutor *executor);
long JoltExecutorFrames(const JoltExecutor *executor);
double JoltExecutorValue(const JoltExecutor *executor, int node);
double JoltExecutorVelocity(const JoltExecutor *executor, int node);

/* Queued numbers, two per event. Drain copies up to `capacity` of them and clears the queue. */
int JoltExecutorQueued(const JoltExecutor *executor);
int JoltExecutorDrain(JoltExecutor *executor, double *out, int capacity);

#ifdef __cplusplus
}
#endif

#endif
