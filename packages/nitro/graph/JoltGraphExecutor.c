#include "JoltGraphExecutor.h"
#include "JoltInteractionCore.h"

struct JoltExecutor { JoltGraph *graph; };

JoltExecutor *JoltExecutorCreate(const double *packed, int count) {
    if (!packed || count <= 0) return NULL;
    JoltGraph *graph = JoltGraphCreate(packed, count);
    if (!graph) return NULL;
    JoltExecutor *executor = calloc(1, sizeof(JoltExecutor));
    executor->graph = graph;
    return executor;
}

void JoltExecutorFree(JoltExecutor *executor) {
    if (!executor) return;
    JoltGraphFree(executor->graph);
    free(executor);
}

int JoltExecutorInputCount(const JoltExecutor *executor) { return executor->graph->inputCount; }
int JoltExecutorInputKind(const JoltExecutor *executor, int input) {
    return input >= 0 && input < executor->graph->inputCount ? executor->graph->inputKind[input] : -1;
}
int JoltExecutorInputAxis(const JoltExecutor *executor, int input) {
    return input >= 0 && input < executor->graph->inputCount ? executor->graph->inputAxis[input] : -1;
}
int JoltExecutorNodeCount(const JoltExecutor *executor) { return executor->graph->nodeCount; }

void JoltExecutorLocate(JoltExecutor *executor, int input, double x, double y) { JoltGraphLocate(executor->graph, input, x, y); }
void JoltExecutorContact(JoltExecutor *executor, int input, int down, int cancelled) {
    JoltGraphContact(executor->graph, input, down, cancelled);
}
void JoltExecutorBegin(JoltExecutor *executor, int input) { JoltGraphBegin(executor->graph, input); }
void JoltExecutorMove(JoltExecutor *executor, int input, double dx, double dy, double vx, double vy) {
    JoltGraphMove(executor->graph, input, dx, dy, vx, vy);
}
void JoltExecutorEnd(JoltExecutor *executor, int input, double vx, double vy, int cancelled) {
    JoltGraphEnd(executor->graph, input, vx, vy, cancelled);
}
void JoltExecutorPinch(JoltExecutor *executor, int input, double factor, double velocity) {
    JoltGraphPinch(executor->graph, input, factor, velocity);
}
void JoltExecutorRotate(JoltExecutor *executor, int input, double degrees, double velocity) {
    JoltGraphRotate(executor->graph, input, degrees, velocity);
}
void JoltExecutorPress(JoltExecutor *executor, int input, int down) { JoltGraphPress(executor->graph, input, down); }
int JoltExecutorTo(JoltExecutor *executor, int node, double target, double velocity, int animated) {
    return JoltGraphTo(executor->graph, node, target, velocity, animated);
}
void JoltExecutorCancel(JoltExecutor *executor) { JoltGraphCancel(executor->graph); }
void JoltExecutorSetReduced(JoltExecutor *executor, int reduced) { executor->graph->reduced = reduced != 0; }

int JoltExecutorStep(JoltExecutor *executor, double seconds) { return JoltGraphStep(executor->graph, seconds); }
int JoltExecutorMoving(const JoltExecutor *executor) { return JoltGraphMoving(executor->graph); }
long JoltExecutorFrames(const JoltExecutor *executor) { return executor->graph->frames; }
double JoltExecutorValue(const JoltExecutor *executor, int node) {
    return node >= 0 && node < executor->graph->nodeCount ? executor->graph->nodes[node].state.position : 0;
}
double JoltExecutorVelocity(const JoltExecutor *executor, int node) {
    return node >= 0 && node < executor->graph->nodeCount ? executor->graph->nodes[node].state.velocity : 0;
}

int JoltExecutorQueued(const JoltExecutor *executor) { return executor->graph->queued; }
int JoltExecutorDrain(JoltExecutor *executor, double *out, int capacity) {
    int count = executor->graph->queued < capacity ? executor->graph->queued : capacity;
    if (count > 0) memcpy(out, executor->graph->queue, sizeof(double) * count);
    executor->graph->queued = 0;
    return count;
}
