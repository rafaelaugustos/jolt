#ifndef JOLT_INTERACTION_CORE_H
#define JOLT_INTERACTION_CORE_H
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include "JoltSpringState.h"

/*
 * Interaction executor, a port of src/core/interaction-core.ts. It reads the packed program
 * from compileInteraction (layout in benchmarks/interaction-program.md), takes input and
 * app-set targets from the adapter, steps springs on the adapter's frame clock and queues
 * only declared events. Plain C so the host tests compile it anywhere.
 */
enum { JoltGraphChannel = 0, JoltGraphDrag = 1, JoltGraphSpring = 2, JoltGraphProgram = 3 };
enum { JoltGraphPanInput = 0, JoltGraphPressInput = 1, JoltGraphPinchInput = 2, JoltGraphRotateInput = 3 };
#define JOLT_GRAPH_FORMAT 2
#define JOLT_GRAPH_REST_DELTA 0.001
#define JOLT_GRAPH_REST_SPEED 0.01

typedef struct {
    int op, a, b, stops, clamp;
    double value, *input, *output;
} JoltGraphInstruction;

typedef struct {
    int kind, source, channel, axis, pointer, snapCount, sourceCount, length;
    double min, max, rubberband, stiffness, damping, mass, projection, *snaps;
    int dismissEvent, hasSmaller, hasLarger, releaseEvent, settleEvent;
    double smaller, larger, dismissDistance, dismissVelocity;
    int *sources;
    JoltGraphInstruction *program;
    double *slotValue, *slotVelocity;
    JoltSpringState state;
    double target, start, finger, extent, resume;
    int held, moving, interrupted, jumped, settling;
} JoltGraphNode;

typedef struct {
    int inputCount, nodeCount, crossingCount, eventCount;
    int *inputKind, *inputAxis, *active, *touching;
    double *translation, *pointer, *speed, *scale, *rotation;
    JoltGraphNode *nodes;
    int *crossEvent, *crossNode, *crossDirection;
    double *crossAt, *crossLast;
    double *queue;
    int queued, capacity, reduced, dirty;
    long frames;
} JoltGraph;

static void JoltGraphFree(JoltGraph *graph) {
    if (!graph) return;
    for (int i = 0; graph->nodes && i < graph->nodeCount; i++) {
        JoltGraphNode *node = &graph->nodes[i];
        free(node->snaps); free(node->sources); free(node->slotValue); free(node->slotVelocity);
        for (int k = 0; node->program && k < node->length; k++) { free(node->program[k].input); free(node->program[k].output); }
        free(node->program);
    }
    free(graph->nodes); free(graph->inputKind); free(graph->inputAxis); free(graph->active); free(graph->touching);
    free(graph->translation); free(graph->pointer); free(graph->speed); free(graph->scale); free(graph->rotation);
    free(graph->crossEvent); free(graph->crossNode); free(graph->crossDirection);
    free(graph->crossAt); free(graph->crossLast); free(graph->queue); free(graph);
}

typedef struct { const double *data; int count, at, failed; } JoltGraphReader;
static double JoltGraphNext(JoltGraphReader *reader) {
    if (reader->failed || reader->at >= reader->count || !isfinite(reader->data[reader->at])) { reader->failed = 1; return 0; }
    return reader->data[reader->at++];
}
static int JoltGraphIndex(JoltGraphReader *reader, double value, int limit) {
    if (value != floor(value) || value < 0 || value >= limit) { reader->failed = 1; return 0; }
    return (int)value;
}

static void JoltGraphEvaluate(JoltGraph *graph, int index);
static void JoltGraphScan(JoltGraph *graph);

/* Returns NULL for a program this executor cannot read; the caller reports it. */
static JoltGraph *JoltGraphCreate(const double *data, int count) {
    JoltGraphReader r = {data, count, 0, 0};
    if (JoltGraphNext(&r) != JOLT_GRAPH_FORMAT || r.failed) return NULL;
    JoltGraph *g = calloc(1, sizeof(JoltGraph));
    g->inputCount = (int)JoltGraphNext(&r); g->nodeCount = (int)JoltGraphNext(&r);
    g->crossingCount = (int)JoltGraphNext(&r); g->eventCount = (int)JoltGraphNext(&r);
    int motions = (int)JoltGraphNext(&r);
    if (r.failed || g->inputCount < 0 || g->nodeCount < 0 || g->crossingCount < 0 || g->eventCount < 0 || motions < 0 ||
        g->inputCount > 64 || g->nodeCount > 4096 || g->crossingCount > 4096 || motions > 4096) { free(g); return NULL; }
    int inputs = g->inputCount > 0 ? g->inputCount : 1, nodes = g->nodeCount > 0 ? g->nodeCount : 1;
    g->inputKind = calloc(inputs, sizeof(int)); g->inputAxis = calloc(inputs, sizeof(int));
    g->active = calloc(inputs, sizeof(int)); g->touching = calloc(inputs, sizeof(int));
    g->translation = calloc(inputs * 2, sizeof(double)); g->pointer = calloc(inputs * 2, sizeof(double));
    g->speed = calloc(inputs * 2, sizeof(double)); g->scale = calloc(inputs, sizeof(double)); g->rotation = calloc(inputs, sizeof(double));
    g->nodes = calloc(nodes, sizeof(JoltGraphNode));
    g->capacity = 16; g->queue = calloc(g->capacity, sizeof(double)); g->dirty = 1;
    for (int i = 0; i < g->inputCount; i++) {
        g->inputKind[i] = (int)JoltGraphNext(&r); g->inputAxis[i] = (int)JoltGraphNext(&r); g->scale[i] = 1;
        if (g->inputKind[i] < JoltGraphPanInput || g->inputKind[i] > JoltGraphRotateInput) r.failed = 1;
    }
    for (int i = 0; i < g->nodeCount && !r.failed; i++) {
        JoltGraphNode *n = &g->nodes[i];
        n->kind = (int)JoltGraphNext(&r); n->source = -1; n->channel = -1; n->mass = 1;
        n->dismissEvent = -1; n->releaseEvent = -1; n->settleEvent = -1;
        double initial = 0; int hasInitial = 1;
        if (n->kind == JoltGraphChannel) {
            n->source = JoltGraphIndex(&r, JoltGraphNext(&r), g->inputCount); n->channel = (int)JoltGraphNext(&r);
            if (n->channel == 8) initial = 1;
        } else if (n->kind == JoltGraphDrag) {
            n->source = JoltGraphIndex(&r, JoltGraphNext(&r), g->inputCount);
            n->axis = (int)JoltGraphNext(&r);
            int input = r.failed ? JoltGraphPressInput : g->inputKind[n->source];
            if (input == JoltGraphPressInput || (input == JoltGraphPanInput && n->axis != 0 && n->axis != 1) ||
                (input == JoltGraphPinchInput && n->axis != 2) || (input == JoltGraphRotateInput && n->axis != 3)) r.failed = 1;
            n->pointer = JoltGraphNext(&r) != 0; initial = JoltGraphNext(&r);
            n->min = JoltGraphNext(&r); n->max = JoltGraphNext(&r); n->rubberband = JoltGraphNext(&r);
            n->stiffness = JoltGraphNext(&r); n->damping = JoltGraphNext(&r); n->mass = JoltGraphNext(&r);
            n->projection = JoltGraphNext(&r);
            double snaps = JoltGraphNext(&r);
            if (snaps < 0 || snaps > 1024) r.failed = 1;
            n->snapCount = r.failed ? 0 : (int)snaps;
            n->snaps = calloc(n->snapCount > 0 ? n->snapCount : 1, sizeof(double));
            for (int s = 0; s < n->snapCount; s++) n->snaps[s] = JoltGraphNext(&r);
            double event = JoltGraphNext(&r);
            if (event >= 0) {
                n->dismissEvent = JoltGraphIndex(&r, event, g->eventCount);
                n->hasSmaller = JoltGraphNext(&r) != 0; n->smaller = JoltGraphNext(&r);
                n->hasLarger = JoltGraphNext(&r) != 0; n->larger = JoltGraphNext(&r);
                n->dismissDistance = JoltGraphNext(&r); n->dismissVelocity = JoltGraphNext(&r);
            }
        } else if (n->kind == JoltGraphSpring) {
            n->source = JoltGraphIndex(&r, JoltGraphNext(&r), i);
            hasInitial = JoltGraphNext(&r) != 0; initial = JoltGraphNext(&r);
            n->stiffness = JoltGraphNext(&r); n->damping = JoltGraphNext(&r); n->mass = JoltGraphNext(&r);
        } else if (n->kind == JoltGraphProgram) {
            double sources = JoltGraphNext(&r);
            if (sources < 0 || sources > 1024) r.failed = 1;
            n->sourceCount = r.failed ? 0 : (int)sources;
            n->sources = calloc(n->sourceCount > 0 ? n->sourceCount : 1, sizeof(int));
            for (int s = 0; s < n->sourceCount; s++) n->sources[s] = JoltGraphIndex(&r, JoltGraphNext(&r), i);
            double length = JoltGraphNext(&r);
            if (length < 1 || length > 1024) r.failed = 1;
            n->length = r.failed ? 0 : (int)length;
            n->program = calloc(n->length > 0 ? n->length : 1, sizeof(JoltGraphInstruction));
            n->slotValue = calloc(n->length > 0 ? n->length : 1, sizeof(double));
            n->slotVelocity = calloc(n->length > 0 ? n->length : 1, sizeof(double));
            for (int s = 0; s < n->length && !r.failed; s++) {
                JoltGraphInstruction *in = &n->program[s];
                in->op = (int)JoltGraphNext(&r); double a = JoltGraphNext(&r), b = JoltGraphNext(&r); in->value = JoltGraphNext(&r);
                in->a = (int)a; in->b = (int)b;
                if (in->op == 2) {
                    double stops = JoltGraphNext(&r);
                    in->clamp = JoltGraphNext(&r) != 0;
                    if (stops < 2 || stops > 1024) { r.failed = 1; break; }
                    in->stops = (int)stops;
                    in->input = calloc(in->stops, sizeof(double)); in->output = calloc(in->stops, sizeof(double));
                    for (int p = 0; p < in->stops; p++) in->input[p] = JoltGraphNext(&r);
                    for (int p = 0; p < in->stops; p++) in->output[p] = JoltGraphNext(&r);
                }
                if (in->op < 0 || in->op > 13) r.failed = 1;
                if (in->op != 1) in->a = JoltGraphIndex(&r, a, in->op == 0 ? n->sourceCount : s);
                if (b >= 0) in->b = JoltGraphIndex(&r, b, s); else in->b = -1;
            }
        } else r.failed = 1;
        if (r.failed) break;
        double position = n->kind == JoltGraphSpring && !hasInitial ? g->nodes[n->source].state.position : initial;
        n->state = (JoltSpringState){position, 0};
        n->target = n->start = n->finger = n->resume = position;
        if (n->kind == JoltGraphProgram) JoltGraphEvaluate(g, i);
    }
    int crossings = g->crossingCount > 0 ? g->crossingCount : 1;
    g->crossEvent = calloc(crossings, sizeof(int)); g->crossNode = calloc(crossings, sizeof(int));
    g->crossDirection = calloc(crossings, sizeof(int));
    g->crossAt = calloc(crossings, sizeof(double)); g->crossLast = calloc(crossings, sizeof(double));
    for (int i = 0; i < g->crossingCount && !r.failed; i++) {
        g->crossEvent[i] = JoltGraphIndex(&r, JoltGraphNext(&r), g->eventCount);
        g->crossNode[i] = JoltGraphIndex(&r, JoltGraphNext(&r), g->nodeCount);
        g->crossAt[i] = JoltGraphNext(&r); g->crossDirection[i] = (int)JoltGraphNext(&r);
        if (!r.failed) g->crossLast[i] = g->nodes[g->crossNode[i]].state.position;
    }
    for (int i = 0; i < motions && !r.failed; i++) {
        int event = JoltGraphIndex(&r, JoltGraphNext(&r), g->eventCount);
        int node = JoltGraphIndex(&r, JoltGraphNext(&r), g->nodeCount);
        double when = JoltGraphNext(&r);
        if (r.failed || g->nodes[node].kind != JoltGraphDrag || (when != 0 && when != 1)) { r.failed = 1; break; }
        if (when == 0) g->nodes[node].releaseEvent = event; else g->nodes[node].settleEvent = event;
    }
    if (r.failed || r.at != count) { JoltGraphFree(g); return NULL; }
    return g;
}

static void JoltGraphPush(JoltGraph *g, int event, double value) {
    if (g->queued + 2 > g->capacity) { g->capacity *= 2; g->queue = realloc(g->queue, g->capacity * sizeof(double)); }
    g->queue[g->queued++] = event; g->queue[g->queued++] = value;
}

static int JoltGraphMoving(const JoltGraph *g) {
    if (g->dirty) return 1;
    for (int i = 0; i < g->nodeCount; i++) if (g->nodes[i].moving) return 1;
    for (int i = 0; i < g->inputCount; i++) if (g->active[i]) return 1;
    return 0;
}

static void JoltGraphSet(JoltGraphNode *n, double value, double velocity) { n->state.position = value; n->state.velocity = velocity; }

static void JoltGraphChannels(JoltGraph *g, int input) {
    double vx = g->speed[input * 2], vy = g->speed[input * 2 + 1];
    for (int i = 0; i < g->nodeCount; i++) {
        JoltGraphNode *n = &g->nodes[i];
        if (n->kind != JoltGraphChannel || n->source != input) continue;
        double tx = g->translation[input * 2], ty = g->translation[input * 2 + 1];
        double px = g->pointer[input * 2], py = g->pointer[input * 2 + 1];
        switch (n->channel) {
            case 0: JoltGraphSet(n, tx, vx); break;
            case 1: JoltGraphSet(n, ty, vy); break;
            case 2: JoltGraphSet(n, vx, 0); break;
            case 3: JoltGraphSet(n, vy, 0); break;
            case 4: JoltGraphSet(n, g->active[input] ? 1 : 0, 0); break;
            case 5: JoltGraphSet(n, g->touching[input] ? 1 : 0, 0); break;
            case 6: JoltGraphSet(n, px, vx); break;
            case 7: JoltGraphSet(n, py, vy); break;
            case 8: JoltGraphSet(n, g->scale[input], vx); break;
            case 9: JoltGraphSet(n, vx, 0); break;
            case 10: JoltGraphSet(n, g->rotation[input], vx); break;
        }
    }
}

static void JoltGraphDetect(JoltGraph *g) { g->dirty = 1; JoltGraphScan(g); }

static double JoltGraphExtent(const JoltGraphNode *n) {
    double span = n->max - n->min;
    return span > 0 && span < 1e8 ? span : 200;
}
static double JoltGraphResist(const JoltGraphNode *n, double finger) {
    double edge = fmax(n->min, fmin(n->max, finger));
    if (n->rubberband <= 0) return edge;
    double distance = finger - edge;
    return edge + (distance * n->rubberband) / (1 + fabs(distance) / n->extent);
}
static int JoltGraphFollows(const JoltGraphNode *n, int input) { return n->kind == JoltGraphDrag && n->source == input; }
static double JoltGraphPointed(const JoltGraph *g, const JoltGraphNode *n) { return g->pointer[n->source * 2 + n->axis]; }

static double JoltGraphRest(const JoltGraphNode *n, double from) {
    if (!n->snapCount) return fmax(n->min, fmin(n->max, from));
    double best = n->snaps[0];
    for (int s = 0; s < n->snapCount; s++) if (fabs(n->snaps[s] - from) < fabs(best - from)) best = n->snaps[s];
    return best;
}

static int JoltGraphFar(const JoltGraphNode *n, double past, double speed) {
    return (n->dismissDistance >= 0 && past >= n->dismissDistance) ||
           (n->dismissVelocity >= 0 && speed >= n->dismissVelocity && past >= 0);
}

static double JoltGraphRelease(JoltGraph *g, JoltGraphNode *n, double velocity) {
    double position = n->state.position;
    if (n->dismissEvent >= 0) {
        double low = n->start, high = n->start;
        if (n->snapCount) {
            low = high = n->snaps[0];
            for (int s = 1; s < n->snapCount; s++) { low = fmin(low, n->snaps[s]); high = fmax(high, n->snaps[s]); }
        }
        int dismiss = 0; double to = 0;
        if (n->hasLarger && JoltGraphFar(n, position - high, velocity)) { dismiss = 1; to = n->larger; }
        else if (n->hasSmaller && JoltGraphFar(n, low - position, -velocity)) { dismiss = 1; to = n->smaller; }
        if (dismiss) { JoltGraphPush(g, n->dismissEvent, to); return to; }
    }
    return JoltGraphRest(n, position + velocity * n->projection);
}

/* Where the pointer is on a pan's view, from its top-left corner; reported before contact and every move. */
static void JoltGraphLocate(JoltGraph *g, int input, double x, double y) {
    if (input < 0 || input >= g->inputCount || g->inputKind[input] != JoltGraphPanInput) return;
    g->pointer[input * 2] = x; g->pointer[input * 2 + 1] = y;
    for (int i = 0; i < g->nodeCount; i++) {
        JoltGraphNode *n = &g->nodes[i];
        if (!JoltGraphFollows(n, input) || !n->jumped || n->held) continue;
        n->extent = JoltGraphExtent(n);
        n->finger = JoltGraphPointed(g, n);
        double position = JoltGraphResist(n, n->finger);
        JoltGraphSet(n, position, 0);
        n->target = position;
    }
    JoltGraphChannels(g, input);
    JoltGraphDetect(g);
}

static void JoltGraphPress(JoltGraph *g, int input, int down) {
    if (input < 0 || input >= g->inputCount || g->inputKind[input] != JoltGraphPressInput || g->touching[input] == (down != 0)) return;
    g->touching[input] = down != 0;
    JoltGraphChannels(g, input);
    JoltGraphDetect(g);
}

static void JoltGraphContact(JoltGraph *g, int input, int down, int cancelled) {
    if (input < 0 || input >= g->inputCount) return;
    if (g->inputKind[input] == JoltGraphPressInput) { JoltGraphPress(g, input, down); return; }
    if (down) {
        if (g->touching[input]) return;
        g->touching[input] = 1;
        for (int i = 0; i < g->nodeCount; i++) {
            JoltGraphNode *n = &g->nodes[i];
            if (!JoltGraphFollows(n, input)) continue;
            if (n->pointer) {
                n->interrupted = 0; n->jumped = 1; n->settling = 0;
                n->resume = n->start = n->state.position;
                n->extent = JoltGraphExtent(n);
                n->finger = JoltGraphPointed(g, n);
                n->state.position = JoltGraphResist(n, n->finger);
            } else {
                n->interrupted = n->moving && !n->held;
                n->resume = n->target;
            }
            n->state.velocity = 0; n->target = n->state.position; n->moving = 0;
        }
    } else {
        if (!g->touching[input]) return;
        g->touching[input] = 0;
        if (g->active[input]) return;
        for (int i = 0; i < g->nodeCount; i++) {
            JoltGraphNode *n = &g->nodes[i];
            if (!JoltGraphFollows(n, input)) continue;
            if (n->jumped) {
                n->jumped = 0; n->moving = 1; n->settling = 1;
                if (cancelled) n->target = n->resume;
                else {
                    n->target = JoltGraphRelease(g, n, 0);
                    if (n->releaseEvent >= 0) JoltGraphPush(g, n->releaseEvent, n->target);
                }
                continue;
            }
            if (!n->interrupted) continue;
            n->interrupted = 0; n->target = n->resume; n->moving = 1;
        }
    }
    JoltGraphDetect(g);
}

static void JoltGraphBegin(JoltGraph *g, int input) {
    if (input < 0 || input >= g->inputCount || g->inputKind[input] == JoltGraphPressInput || g->active[input]) return;
    g->active[input] = 1; g->touching[input] = 1;
    g->translation[input * 2] = g->translation[input * 2 + 1] = 0;
    g->speed[input * 2] = g->speed[input * 2 + 1] = 0;
    g->scale[input] = 1; g->rotation[input] = 0;
    for (int i = 0; i < g->nodeCount; i++) {
        JoltGraphNode *n = &g->nodes[i];
        if (!JoltGraphFollows(n, input)) continue;
        double position = n->state.position;
        n->held = 1; n->moving = 1; n->interrupted = 0; n->settling = 0; n->state.velocity = 0;
        n->extent = JoltGraphExtent(n);
        if (n->jumped) {
            n->jumped = 0; n->start = n->resume; n->finger = JoltGraphPointed(g, n); n->target = position;
            continue;
        }
        n->start = position;
        double edge = fmax(n->min, fmin(n->max, position)), over = position - edge;
        if (over == 0 || n->rubberband <= 0) n->finger = n->rubberband <= 0 ? edge : position;
        else {
            n->extent = fmax(n->extent, 2 * fabs(over) / n->rubberband);
            double distance = fabs(over) / (n->rubberband - fabs(over) / n->extent);
            n->finger = edge + (over > 0 ? distance : -distance);
        }
        n->target = position;
    }
    JoltGraphChannels(g, input);
    JoltGraphDetect(g);
}

static void JoltGraphMove(JoltGraph *g, int input, double dx, double dy, double vx, double vy) {
    if (input < 0 || input >= g->inputCount || g->inputKind[input] != JoltGraphPanInput || !g->active[input]) return;
    g->translation[input * 2] += dx; g->translation[input * 2 + 1] += dy;
    g->speed[input * 2] = vx; g->speed[input * 2 + 1] = vy;
    for (int i = 0; i < g->nodeCount; i++) {
        JoltGraphNode *n = &g->nodes[i];
        if (!JoltGraphFollows(n, input) || !n->held) continue;
        n->finger = n->pointer ? JoltGraphPointed(g, n) : n->finger + (n->axis == 0 ? dx : dy);
        double position = JoltGraphResist(n, n->finger);
        JoltGraphSet(n, position, n->axis == 0 ? vx : vy);
        n->target = position;
    }
    JoltGraphChannels(g, input);
    JoltGraphDetect(g);
}

/* Pinch scale change since the last call, as a factor, with the pinch velocity in scale/s. */
static void JoltGraphPinch(JoltGraph *g, int input, double factor, double velocity) {
    if (input < 0 || input >= g->inputCount || g->inputKind[input] != JoltGraphPinchInput || !g->active[input]) return;
    if (!(factor > 0) || !isfinite(factor)) return;
    g->scale[input] *= factor;
    g->speed[input * 2] = velocity; g->speed[input * 2 + 1] = 0;
    for (int i = 0; i < g->nodeCount; i++) {
        JoltGraphNode *n = &g->nodes[i];
        if (!JoltGraphFollows(n, input) || !n->held) continue;
        n->finger *= factor;
        double position = JoltGraphResist(n, n->finger);
        JoltGraphSet(n, position, velocity * n->finger / g->scale[input]);
        n->target = position;
    }
    JoltGraphChannels(g, input);
    JoltGraphDetect(g);
}

/* Rotation since the last call in degrees, with the rotation velocity in degrees/s. */
static void JoltGraphRotate(JoltGraph *g, int input, double degrees, double velocity) {
    if (input < 0 || input >= g->inputCount || g->inputKind[input] != JoltGraphRotateInput || !g->active[input]) return;
    g->rotation[input] += degrees;
    g->speed[input * 2] = velocity; g->speed[input * 2 + 1] = 0;
    for (int i = 0; i < g->nodeCount; i++) {
        JoltGraphNode *n = &g->nodes[i];
        if (!JoltGraphFollows(n, input) || !n->held) continue;
        n->finger += degrees;
        double position = JoltGraphResist(n, n->finger);
        JoltGraphSet(n, position, velocity);
        n->target = position;
    }
    JoltGraphChannels(g, input);
    JoltGraphDetect(g);
}

static void JoltGraphEnd(JoltGraph *g, int input, double vx, double vy, int cancelled) {
    if (input < 0 || input >= g->inputCount) return;
    if (g->inputKind[input] == JoltGraphPressInput) { JoltGraphPress(g, input, 0); return; }
    if (!g->active[input]) { JoltGraphContact(g, input, 0, cancelled); return; }
    g->active[input] = 0; g->touching[input] = 0;
    int kind = g->inputKind[input];
    for (int i = 0; i < g->nodeCount; i++) {
        JoltGraphNode *n = &g->nodes[i];
        if (!JoltGraphFollows(n, input) || !n->held) continue;
        n->held = 0; n->moving = 1; n->settling = 1;
        double velocity = cancelled ? 0 : kind == JoltGraphPinchInput ? vx * n->finger / g->scale[input] : n->axis == 1 ? vy : vx;
        n->target = cancelled ? JoltGraphRest(n, n->start) : JoltGraphRelease(g, n, velocity);
        n->state.velocity = velocity;
        if (!cancelled && n->releaseEvent >= 0) JoltGraphPush(g, n->releaseEvent, n->target);
        if (n->target == n->state.position && velocity == 0) n->moving = 0;
    }
    g->speed[input * 2] = g->speed[input * 2 + 1] = 0;
    JoltGraphChannels(g, input);
    JoltGraphDetect(g);
}

/* Moves a drag value to `target` within its bounds with its own spring; a NAN `velocity` keeps the current one. */
static int JoltGraphTo(JoltGraph *g, int node, double target, double velocity, int animated) {
    if (node < 0 || node >= g->nodeCount || g->nodes[node].kind != JoltGraphDrag || !isfinite(target)) return 0;
    JoltGraphNode *n = &g->nodes[node];
    double goal = fmax(n->min, fmin(n->max, target));
    n->held = 0; n->jumped = 0; n->interrupted = 0; n->settling = 1; n->target = goal;
    if (!animated) { JoltGraphSet(n, goal, 0); n->moving = 0; }
    else {
        if (isfinite(velocity)) n->state.velocity = velocity;
        n->moving = n->state.position != goal || n->state.velocity != 0;
    }
    JoltGraphDetect(g);
    return 1;
}

static void JoltGraphCancel(JoltGraph *g) {
    for (int input = 0; input < g->inputCount; input++) {
        if (g->inputKind[input] == JoltGraphPressInput) JoltGraphPress(g, input, 0);
        else if (g->active[input]) JoltGraphEnd(g, input, 0, 0, 1);
        else JoltGraphContact(g, input, 0, 1);
    }
}

static void JoltGraphEvaluate(JoltGraph *g, int index) {
    JoltGraphNode *n = &g->nodes[index];
    int moving = 0;
    for (int i = 0; i < n->length; i++) {
        const JoltGraphInstruction *in = &n->program[i];
        int reads = in->op != 0 && in->op != 1;
        double x = reads ? n->slotValue[in->a] : 0, xv = reads ? n->slotVelocity[in->a] : 0;
        double y = in->b >= 0 ? n->slotValue[in->b] : 0, yv = in->b >= 0 ? n->slotVelocity[in->b] : 0;
        double value = 0, velocity = 0;
        switch (in->op) {
            case 0: {
                const JoltGraphNode *from = &g->nodes[n->sources[in->a]];
                value = from->state.position; velocity = from->state.velocity; moving |= from->moving;
                break;
            }
            case 1: value = in->value; break;
            case 2: {
                int last = in->stops - 1;
                if (in->clamp && x <= in->input[0]) value = in->output[0];
                else if (in->clamp && x >= in->input[last]) value = in->output[last];
                else {
                    int k = 0;
                    while (k < last - 1 && x > in->input[k + 1]) k++;
                    double slope = (in->output[k + 1] - in->output[k]) / (in->input[k + 1] - in->input[k]);
                    value = in->output[k] + (x - in->input[k]) * slope; velocity = xv * slope;
                }
                break;
            }
            case 3: value = x + y; velocity = xv + yv; break;
            case 4: value = x - y; velocity = xv - yv; break;
            case 5: value = x * y; velocity = xv * y + x * yv; break;
            case 6: if (y != 0) { value = x / y; velocity = (xv * y - x * yv) / (y * y); } break;
            case 7: value = fmin(x, y); velocity = x < y ? xv : x > y ? yv : 0; break;
            case 8: value = fmax(x, y); velocity = x > y ? xv : x < y ? yv : 0; break;
            case 9: value = fmin(in->value, fmax(y, x)); velocity = x <= y || x >= in->value ? 0 : xv; break;
            case 10: value = fabs(x); velocity = (x < 0 ? -1 : x > 0 ? 1 : 0) * xv; break;
            case 11: value = sin(x); velocity = cos(x) * xv; break;
            case 12: value = cos(x); velocity = -sin(x) * xv; break;
            case 13: value = xv; break;
        }
        n->slotVelocity[i] = isfinite(value) && isfinite(velocity) ? velocity : 0;
        n->slotValue[i] = isfinite(value) ? value : 0;
    }
    JoltGraphSet(n, n->slotValue[n->length - 1], n->slotVelocity[n->length - 1]);
    n->moving = moving;
}

static void JoltGraphAdvance(JoltGraph *g, int index, double seconds) {
    JoltGraphNode *n = &g->nodes[index];
    if (n->kind == JoltGraphChannel) return;
    if (n->kind == JoltGraphProgram) { JoltGraphEvaluate(g, index); return; }
    if (n->kind == JoltGraphDrag && n->held) return;
    double target = n->kind == JoltGraphSpring ? g->nodes[n->source].state.position : n->target;
    int following = n->kind == JoltGraphSpring && g->nodes[n->source].moving;
    if (n->kind == JoltGraphDrag && !n->moving) return;
    if (g->reduced) n->state = (JoltSpringState){target, 0};
    else n->state = JoltSpringAdvance(n->state, target, n->stiffness, n->damping, n->mass, seconds);
    int rest = fabs(n->state.position - target) <= JOLT_GRAPH_REST_DELTA && fabs(n->state.velocity) <= JOLT_GRAPH_REST_SPEED;
    if (rest && !following) n->state = (JoltSpringState){target, 0};
    n->moving = following || !rest;
}

static int JoltGraphStep(JoltGraph *g, double seconds) {
    g->frames++; g->dirty = 0;
    double remaining = fmax(0, seconds);
    if (remaining <= 1e-9) for (int i = 0; i < g->nodeCount; i++) JoltGraphAdvance(g, i, 0);
    while (remaining > 1e-9) {
        double dt = fmin(remaining, 1.0 / 240);
        remaining -= dt;
        for (int i = 0; i < g->nodeCount; i++) JoltGraphAdvance(g, i, dt);
    }
    JoltGraphScan(g);
    for (int i = 0; i < g->nodeCount; i++) {
        JoltGraphNode *n = &g->nodes[i];
        if (!n->settling || n->moving || n->held || g->touching[n->source]) continue;
        n->settling = 0;
        if (n->settleEvent >= 0) JoltGraphPush(g, n->settleEvent, n->state.position);
    }
    return JoltGraphMoving(g);
}

static void JoltGraphScan(JoltGraph *g) {
    for (int i = 0; i < g->crossingCount; i++) {
        double value = g->nodes[g->crossNode[i]].state.position, last = g->crossLast[i], at = g->crossAt[i];
        int direction = g->crossDirection[i];
        int up = last < at && value >= at, down = last > at && value <= at;
        if ((direction >= 0 && up) || (direction <= 0 && down)) JoltGraphPush(g, g->crossEvent[i], value);
        g->crossLast[i] = value;
    }
}
#endif
