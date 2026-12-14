#include "JoltInteractionCore.h"
#include <stdio.h>

static void events(JoltGraph *graph) {
    if (!graph->queued) return;
    printf("E");
    for (int i = 0; i < graph->queued; i++) printf(" %.17g", graph->queue[i]);
    printf("\n");
    graph->queued = 0;
}

int main(void) {
    int count;
    if (scanf("%d", &count) != 1) return 2;
    double *packed = malloc(sizeof(double) * (count > 0 ? count : 1));
    for (int i = 0; i < count; i++) if (scanf("%lf", &packed[i]) != 1) return 2;
    JoltGraph *graph = JoltGraphCreate(packed, count);
    free(packed);
    if (!graph) { printf("invalid\n"); return 1; }
    char command[2];
    while (scanf("%1s", command) == 1) {
        int input, flag, other;
        double dx, dy, vx, vy, seconds;
        switch (command[0]) {
            case 'c': if (scanf("%d %d %d", &input, &flag, &other) != 3) return 1; JoltGraphContact(graph, input, flag, other); break;
            case 'l': if (scanf("%d %lf %lf", &input, &dx, &dy) != 3) return 1; JoltGraphLocate(graph, input, dx, dy); break;
            case 'n': if (scanf("%d %lf %lf", &input, &dx, &vx) != 3) return 1; JoltGraphPinch(graph, input, dx, vx); break;
            case 'o': if (scanf("%d %lf %lf", &input, &dx, &vx) != 3) return 1; JoltGraphRotate(graph, input, dx, vx); break;
            case 't': if (scanf("%d %lf %lf %d", &input, &dx, &vx, &flag) != 4) return 1; JoltGraphTo(graph, input, dx, vx, flag); break;
            case 'b': if (scanf("%d", &input) != 1) return 1; JoltGraphBegin(graph, input); break;
            case 'm': if (scanf("%d %lf %lf %lf %lf", &input, &dx, &dy, &vx, &vy) != 5) return 1; JoltGraphMove(graph, input, dx, dy, vx, vy); break;
            case 'e': if (scanf("%d %lf %lf %d", &input, &vx, &vy, &flag) != 4) return 1; JoltGraphEnd(graph, input, vx, vy, flag); break;
            case 'p': if (scanf("%d %d", &input, &flag) != 2) return 1; JoltGraphPress(graph, input, flag); break;
            case 'x': JoltGraphCancel(graph); break;
            case 'r': if (scanf("%d", &flag) != 1) return 1; graph->reduced = flag; break;
            case 's': {
                if (scanf("%lf", &seconds) != 1) return 1;
                int moving = JoltGraphStep(graph, seconds);
                events(graph);
                printf("S %d %ld", moving, graph->frames);
                for (int i = 0; i < graph->nodeCount; i++) printf(" %.17g %.17g", graph->nodes[i].state.position, graph->nodes[i].state.velocity);
                printf("\n");
                continue;
            }
            default: return 2;
        }
        events(graph);
    }
    JoltGraphFree(graph);
    return 0;
}
